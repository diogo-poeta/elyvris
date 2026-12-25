"""A local stand-in for the Elyvris accounts project (Supabase Auth and REST), for tests and previews.

  python website/scripts/accounts_mock_server.py            # serves http://127.0.0.1:8775

It follows the parts of the Supabase API that the site uses, and applies the same rules as the SQL
(each person sees only their rows, the opt-in, two-factor, 500 items, 1 MB, revisions). Accounts live
in memory and vanish when it stops. Test helpers live under /mock/. It is not secure and must never
be exposed: it accepts any redirect to 127.0.0.1 or localhost and signs its tokens with nothing.
"""
import base64
import hashlib
import hmac
import json
import re
import secrets
import struct
import sys
import time
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit

PORT = 8775
TOOLS = {"studio", "coating", "atlas", "notes"}
LOCAL = re.compile(r"^http://(127\.0\.0\.1|localhost)(:\d+)?/")

users = {}        # id -> user record
by_email = {}     # email -> id
refresh = {}      # refresh token -> (user id, aal, amr)
codes = {}        # PKCE auth code -> (user id, challenge, provider)
mail = {}         # email -> last {token_hash, type}
challenges = {}   # challenge id -> factor id
settings = {}     # user id -> row
rows = {}         # id -> row
orgs = {}         # id -> company
members = {}      # "org:user" -> membership
invites = {}      # id -> invitation (token_hash never sent)
versions = {}     # "item:number" -> earlier state of a company's coating
notes = {}        # id -> note on company work
keys = {}         # "org:generation" -> the company key, encrypted in the browser
log = []          # what the server was asked to do, for the tests


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def totp(secret, at=None):
    key = base64.b32decode(secret)
    counter = int((at or time.time()) // 30)
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    o = digest[-1] & 15
    return "%06d" % ((struct.unpack(">I", digest[o:o + 4])[0] & 0x7FFFFFFF) % 1000000)


def public_user(u):
    return {"id": u["id"], "aud": "authenticated", "role": "authenticated", "email": u["email"],
            "email_confirmed_at": u["confirmed"], "confirmed_at": u["confirmed"], "created_at": u["created"],
            "last_sign_in_at": u.get("last"), "app_metadata": {"provider": u["identities"][0]["provider"] if u["identities"] else "email",
                                                                 "providers": [i["provider"] for i in u["identities"]]},
            "user_metadata": {}, "identities": u["identities"], "factors": [
                {"id": f["id"], "factor_type": "totp", "friendly_name": f["name"], "status": f["status"], "created_at": f["created"], "updated_at": f["created"]}
                for f in u["factors"]]}


def session_for(uid, aal="aal1", amr=None):
    u = users[uid]
    u["last"] = now_iso()
    amr = amr or [{"method": "password", "timestamp": int(time.time())}]
    exp = int(time.time()) + 900
    claims = {"sub": uid, "aud": "authenticated", "role": "authenticated", "email": u["email"], "aal": aal, "amr": amr,
              "exp": exp, "iat": int(time.time()), "session_id": str(uuid.uuid4()), "is_anonymous": False}
    token = b64(b'{"alg":"HS256","typ":"JWT"}') + "." + b64(json.dumps(claims).encode()) + "." + b64(b"mock-signature")
    rt = secrets.token_urlsafe(24)
    refresh[rt] = (uid, aal, amr)
    return {"access_token": token, "token_type": "bearer", "expires_in": 900, "expires_at": exp,
            "refresh_token": rt, "user": public_user(u)}


def claims_of(headers):
    a = headers.get("Authorization", "")
    if not a.startswith("Bearer ") or a.count(".") != 2:
        return None
    try:
        c = json.loads(base64.urlsafe_b64decode(a.split(".")[1] + "=="))
    except ValueError:
        return None
    if c.get("sub") not in users or c.get("exp", 0) < time.time():
        return None
    return c


def new_user(email, password=None, provider="email", confirmed=False):
    uid = str(uuid.uuid4())
    users[uid] = {"id": uid, "email": email, "password": password, "confirmed": now_iso() if confirmed else None,
                  "created": now_iso(), "identities": [], "factors": []}
    add_identity(users[uid], provider)
    by_email[email] = uid
    return users[uid]


def add_identity(u, provider):
    u["identities"].append({"id": str(uuid.uuid4()), "identity_id": str(uuid.uuid4()), "user_id": u["id"], "provider": provider,
                            "identity_data": {"email": u["email"], "sub": u["id"]}, "created_at": now_iso()})


def mfa_ok(c):
    return c.get("aal") == "aal2" or not any(f["status"] == "verified" for f in users[c["sub"]]["factors"])


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def cors(self):
        origin = self.headers.get("Origin")
        if origin and LOCAL.match(origin + "/"):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", self.headers.get("Access-Control-Request-Headers") or "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
            self.send_header("Access-Control-Expose-Headers", "Content-Range, X-Supabase-Api-Version")

    def reply(self, status, body=None, headers=None):
        data = b"" if body is None else json.dumps(body).encode()
        self.send_response(status)
        self.cors()
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        if body is not None:
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def error(self, status, code, msg):
        self.reply(status, {"code": status, "error_code": code, "msg": msg, "message": msg})

    def pg(self, status, code, msg):   # PostgREST's error shape
        self.reply(status, {"code": code, "message": msg, "details": None, "hint": None})

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if not n:
            return {}
        try:
            return json.loads(self.rfile.read(n))
        except ValueError:
            return {}

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_GET(self):
        self.route("GET")

    def do_POST(self):
        self.route("POST")

    def do_PUT(self):
        self.route("PUT")

    def do_PATCH(self):
        self.route("PATCH")

    def do_DELETE(self):
        self.route("DELETE")

    def route(self, method):
        u = urlsplit(self.path)
        q = {k: v[-1] for k, v in parse_qs(u.query, keep_blank_values=True).items()}
        path = u.path
        log.append({"method": method, "path": path, "query": q, "apikey": self.headers.get("apikey")})
        if path.startswith("/mock/"):
            return self.mock(method, path, q)
        if self.headers.get("apikey") != "mock-publishable-key" and not path.endswith("/authorize"):
            return self.error(401, "no_api_key", "No API key found in request")
        if path.startswith("/auth/v1/"):
            return self.auth(method, path[len("/auth/v1"):], q)
        if path.startswith("/rest/v1/"):
            return self.rest(method, path[len("/rest/v1/"):], q)
        self.error(404, "not_found", "not found")

    # ---------------------------------------------------------------- test helpers
    def mock(self, method, path, q):
        if path == "/mock/reset":
            for d in (users, by_email, refresh, codes, mail, challenges, settings, rows, orgs, members, invites, versions, notes, keys):
                d.clear()
            log.clear()
            return self.reply(200, {"ok": True})
        if path == "/mock/mail":
            return self.reply(200, mail.get(q.get("email", "")) or {})
        if path == "/mock/totp":
            u = users.get(by_email.get(q.get("email", ""), ""))
            f = u and next((f for f in u["factors"]), None)
            return self.reply(200, {"code": totp(f["secret"]) if f else None})
        if path == "/mock/log":
            return self.reply(200, log[-200:])
        if path == "/mock/rows":
            return self.reply(200, list(rows.values()))
        if path == "/mock/team":
            return self.reply(200, {"versions": list(versions.values()), "notes": list(notes.values()), "keys": list(keys.values())})
        if path == "/mock/orgs":
            return self.reply(200, {"orgs": list(orgs.values()), "members": list(members.values()),
                                    "invites": [{k: v for k, v in i.items() if k != "token_hash"} for i in invites.values()]})
        if path == "/mock/age-sign-in":   # make every session look like an old sign-in
            for rt, (uid, aal, amr) in list(refresh.items()):
                refresh[rt] = (uid, aal, [{**m, "timestamp": m["timestamp"] - 3600} for m in amr])
            return self.reply(200, {"ok": True})
        self.error(404, "not_found", "no such helper")

    # ---------------------------------------------------------------- auth
    def auth(self, method, path, q):
        b = self.body() if method in ("POST", "PUT") else {}
        if method == "GET" and path == "/authorize" or method == "GET" and path == "/user/identities/authorize":
            return self.authorize(path, q)
        if method == "POST" and path == "/signup":
            email, pw = str(b.get("email", "")).lower(), b.get("password", "")
            if len(pw) < 12:
                return self.error(422, "weak_password", "Password should be at least 12 characters.")
            if pw == "password1234":
                return self.error(422, "weak_password", "Password is known to be weak and easy to guess")
            if email in by_email:   # as Supabase with confirmations on: answer as for a new address
                return self.reply(200, {"id": str(uuid.uuid4()), "email": email, "identities": []})
            nu = new_user(email, pw)
            mail[email] = {"token_hash": "h" + secrets.token_hex(16), "type": "signup", "redirect_to": q.get("redirect_to")}
            return self.reply(200, public_user(nu))
        if method == "POST" and path == "/verify":
            email = next((e for e, m in mail.items() if m.get("token_hash") == b.get("token_hash")), None)
            if not email or mail[email]["type"] != b.get("type") and not (b.get("type") == "email" and mail[email]["type"] == "signup"):
                return self.error(403, "otp_expired", "Email link is invalid or has expired")
            del mail[email]
            uid = by_email[email]
            users[uid]["confirmed"] = users[uid]["confirmed"] or now_iso()
            return self.reply(200, session_for(uid, amr=[{"method": "otp", "timestamp": int(time.time())}]))
        if method == "POST" and path == "/token":
            grant = q.get("grant_type")
            if grant == "password":
                uid = by_email.get(str(b.get("email", "")).lower())
                if not uid or users[uid]["password"] != b.get("password") or not users[uid]["confirmed"]:
                    return self.error(400, "invalid_credentials", "Invalid login credentials")
                return self.reply(200, session_for(uid))
            if grant == "refresh_token":
                t = refresh.pop(b.get("refresh_token"), None)
                if not t or t[0] not in users:
                    return self.error(400, "refresh_token_not_found", "Invalid Refresh Token")
                return self.reply(200, session_for(*t))
            if grant == "pkce":
                c = codes.pop(b.get("auth_code"), None)
                verifier = str(b.get("code_verifier", ""))
                if not c or b64(hashlib.sha256(verifier.encode()).digest()) != c[1]:
                    return self.error(400, "bad_code_verifier", "code challenge does not match previously saved code verifier")
                return self.reply(200, session_for(c[0], amr=[{"method": "oauth", "timestamp": int(time.time())}]))
            return self.error(400, "unsupported_grant_type", "unsupported grant type")
        if method == "POST" and path == "/recover":
            email = str(b.get("email", "")).lower()
            if email in by_email:
                mail[email] = {"token_hash": "r" + secrets.token_hex(16), "type": "recovery"}
            return self.reply(200, {})
        c = claims_of(self.headers)
        if not c:
            return self.error(401, "bad_jwt", "invalid JWT")
        u = users[c["sub"]]
        if path == "/logout":
            scope = q.get("scope", "global")
            if scope == "global":   # as Supabase: refresh tokens die now, access tokens at their expiry
                for rt in [rt for rt, t in refresh.items() if t[0] == u["id"]]:
                    del refresh[rt]
            return self.reply(204)
        if method == "GET" and path == "/user":
            return self.reply(200, public_user(u))
        if method == "PUT" and path == "/user":
            if "password" in b:
                if len(b["password"]) < 12:
                    return self.error(422, "weak_password", "Password should be at least 12 characters.")
                if b["password"] == u["password"]:
                    return self.error(422, "same_password", "New password should be different from the old password.")
                u["password"] = b["password"]
            return self.reply(200, public_user(u))
        if method == "POST" and path == "/factors":
            secret = base64.b32encode(secrets.token_bytes(20)).decode()
            f = {"id": str(uuid.uuid4()), "name": b.get("friendly_name") or "Authenticator", "status": "unverified", "secret": secret, "created": now_iso()}
            u["factors"].append(f)
            uri = "otpauth://totp/Elyvris:" + u["email"] + "?" + urlencode({"secret": secret, "issuer": "Elyvris"})
            svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/></svg>'
            return self.reply(200, {"id": f["id"], "type": "totp", "friendly_name": f["name"],
                                    "totp": {"qr_code": "data:image/svg+xml;utf-8," + svg, "secret": secret, "uri": uri}})
        m = re.match(r"^/factors/([\w-]+)(/challenge|/verify)?$", path)
        if m:
            f = next((f for f in u["factors"] if f["id"] == m.group(1)), None)
            if not f:
                return self.error(404, "mfa_factor_not_found", "Factor not found")
            if method == "POST" and m.group(2) == "/challenge":
                cid = str(uuid.uuid4())
                challenges[cid] = f["id"]
                return self.reply(200, {"id": cid, "type": "totp", "expires_at": int(time.time()) + 300})
            if method == "POST" and m.group(2) == "/verify":
                if challenges.pop(b.get("challenge_id"), None) != f["id"] or b.get("code") not in (totp(f["secret"]), totp(f["secret"], time.time() - 30)):
                    return self.error(422, "mfa_verification_failed", "Invalid TOTP code entered")
                f["status"] = "verified"
                return self.reply(200, session_for(u["id"], "aal2", list(c.get("amr", [])) + [{"method": "totp", "timestamp": int(time.time())}]))
            if method == "DELETE" and not m.group(2):
                if f["status"] == "verified" and c.get("aal") != "aal2":
                    return self.error(403, "insufficient_aal", "AAL2 required to unenroll verified factor")
                u["factors"].remove(f)
                return self.reply(200, {"id": f["id"]})
        m = re.match(r"^/user/identities/([\w-]+)$", path)
        if method == "DELETE" and m:
            if len(u["identities"]) < 2:
                return self.error(422, "single_identity_not_deletable", "User must have at least 1 identity after unlinking")
            u["identities"] = [i for i in u["identities"] if i["identity_id"] != m.group(1)]
            return self.reply(204)
        self.error(404, "not_found", "not found")

    def authorize(self, path, q):
        target = q.get("redirect_to", "")
        if not LOCAL.match(target) or not target.split("?")[0].endswith("/account.html"):
            return self.error(400, "bad_redirect", "redirect_to is not allowed")
        if q.get("code_challenge_method", "").lower() != "s256" or not q.get("code_challenge"):
            return self.error(400, "pkce_required", "PKCE is required")
        provider = q.get("provider", "")
        if provider not in ("google", "github", "azure"):
            return self.error(400, "bad_provider", "Unsupported provider")
        if path == "/authorize":
            email = provider + "-user@test.invalid"
            uid = by_email.get(email) or new_user(email, provider=provider, confirmed=True)["id"]
        else:
            c = claims_of(self.headers)
            if not c:
                return self.error(401, "bad_jwt", "invalid JWT")
            uid = c["sub"]
            if not any(i["provider"] == provider for i in users[uid]["identities"]):
                add_identity(users[uid], provider)
        code = secrets.token_urlsafe(16)
        codes[code] = (uid, q["code_challenge"], provider)
        location = target + ("&" if "?" in target else "?") + "code=" + code
        if q.get("skip_http_redirect") == "true":
            return self.reply(200, {"url": location})
        self.send_response(302)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.end_headers()

    # ---------------------------------------------------------------- rest (the PostgREST subset the site uses)
    def rest(self, method, table, q):
        c = claims_of(self.headers)
        if not c:
            return self.pg(401, "42501", "permission denied")
        uid = c["sub"]
        aal2 = c.get("aal") == "aal2"
        host = lambda org: (orgs.get(org) or {}).get("host_id")   # a shared project belongs to a company, its host
        direct = lambda org: (members.get(f"{org}:{uid}") or {}).get("role")
        role = lambda org: (host(org) and direct(host(org))) or direct(org)
        org_ok = lambda org: aal2 or not any((orgs.get(o) or {}).get("require_mfa") for o in (org, host(org)))
        writer = lambda org: role(org) in ("owner", "admin", "member") and org_ok(org)
        manager = lambda org: role(org) in ("owner", "admin") and org_ok(org)
        owners = lambda org: [m for m in members.values() if m["org_id"] == org and m["role"] == "owner"]
        if table.startswith("rpc/"):
            if method != "POST":
                return self.pg(405, "PGRST", "method not allowed")
            if not mfa_ok(c):
                return self.pg(403, "42501", "two-factor needed")
            return self.rpc(table[4:], self.body(), c, uid, role, org_ok, manager, owners)
        if table not in ("saved_work", "account_settings", "organizations", "organization_members", "organization_invites",
                         "saved_work_versions", "work_notes", "organization_keys"):
            return self.pg(404, "42P01", "relation does not exist")
        if not mfa_ok(c):   # the restrictive two-factor policy: nothing is visible
            return self.reply(200, [] if method == "GET" else None) if method in ("GET", "PATCH", "DELETE") else self.pg(403, "42501", "new row violates row-level security policy")
        prefer = self.headers.get("Prefer", "")
        single = "vnd.pgrst.object" in self.headers.get("Accept", "")
        cols = [x for x in q.get("select", "*").split(",") if x]
        if table == "organization_invites" and ("*" in cols or "token_hash" in cols):
            return self.pg(401, "42501", "permission denied for table organization_invites")
        filters = {k: v for k, v in q.items() if k not in ("select", "order", "limit", "offset", "on_conflict", "columns")}
        store = {"saved_work": rows, "account_settings": settings, "organizations": orgs,
                 "organization_members": members, "organization_invites": invites,
                 "saved_work_versions": versions, "work_notes": notes, "organization_keys": keys}[table]

        def can_see(r):
            if table == "account_settings":
                return r["user_id"] == uid
            if table == "saved_work":
                return (r.get("org_id") is None and r["user_id"] == uid) or (r.get("org_id") is not None and role(r["org_id"]) and org_ok(r["org_id"]))
            if table == "organizations":
                return bool(role(r["id"])) and org_ok(r["id"])
            if table in ("organization_members", "saved_work_versions", "work_notes", "organization_keys"):
                return bool(role(r["org_id"])) and org_ok(r["org_id"])
            return manager(r["org_id"])

        def visible():
            out = [r for r in store.values() if can_see(r)]
            for k, v in filters.items():
                op, _, val = v.partition(".")
                if op == "eq":
                    out = [r for r in out if str(r.get(k)).lower() == val.lower()]
                elif op == "is" and val == "null":
                    out = [r for r in out if r.get(k) is None]
                else:
                    return None
            return out

        def shape(found):
            found = [{k: r[k] for k in r if (cols == ["*"] or k in cols) and k != "token_hash"} for r in found]
            if "order" in q:
                key, _, way = q["order"].partition(".")
                key = key.split(",")[0]
                found.sort(key=lambda r: r.get(key) if r.get(key) is not None else "", reverse=way.split(",")[0].startswith("desc"))
            if single:
                if len(found) != 1:
                    return self.pg(406, "PGRST116", "JSON object requested, multiple (or no) rows returned")
                return self.reply(200, found[0])
            start = int(q.get("offset", 0))
            return self.reply(200, found[start:start + int(q.get("limit", 1000))])

        saving = settings.get(uid, {}).get("save_to_account")
        found = visible() if method in ("GET", "PATCH", "DELETE") else []
        if found is None:
            return self.pg(400, "PGRST100", "unsupported filter")
        if method == "GET":
            return shape(found)
        if method in ("PATCH", "DELETE") and table in ("saved_work_versions", "organization_keys") or method == "PATCH" and table == "work_notes":
            return self.pg(403, "42501", "permission denied for table " + table)
        if method == "DELETE":
            for r in found:
                if table == "work_notes":
                    if manager(r["org_id"]) or (role(r["org_id"]) in ("member", "commenter") and r["written_by"] == uid):
                        notes.pop(r["id"], None)
                    continue
                if table == "saved_work":
                    ok = (r.get("org_id") is None) or manager(r["org_id"]) or (role(r["org_id"]) == "member" and r["user_id"] == uid)
                    if ok:
                        self.drop_item(r["id"])
                elif table == "account_settings":
                    continue   # no delete policy
                elif table == "organizations":
                    if role(r["id"]) == "owner" or host(r["id"]) and manager(r["id"]):
                        self.drop_org(r["id"])
                elif table == "organization_members":
                    me_owner = role(r["org_id"]) == "owner"
                    if r["user_id"] == uid or (manager(r["org_id"]) and (r["role"] != "owner" or me_owner)):
                        if r["role"] == "owner" and len(owners(r["org_id"])) <= 1:
                            return self.pg(400, "P0001", "a company needs an owner: make someone else owner first, or delete the company")
                        members.pop(f"{r['org_id']}:{r['user_id']}", None)
                elif manager(r["org_id"]):
                    invites.pop(r["id"], None)
            return self.reply(204)
        if method == "PATCH":
            b = self.body()
            changed = []
            for r in found:
                if table == "saved_work":
                    if not ((r.get("org_id") is None and r["user_id"] == uid) or (r.get("org_id") and writer(r["org_id"]))):
                        continue
                    if not saving:
                        return self.pg(403, "42501", "new row violates row-level security policy")
                    if b.get("user_id", r["user_id"]) != r["user_id"] or b.get("tool", r["tool"]) != r["tool"] or b.get("org_id", r.get("org_id")) != r.get("org_id"):
                        return self.pg(403, "42501", "owner, company, id, tool and creation time cannot change")
                    new_state = "data" in b and b["data"] != r["data"]
                    r.update({k: v for k, v in b.items() if k in ("name", "data", "format_version")})
                    r["revision"] += 1
                    r["updated_by"] = uid
                    r["updated_at"] = now_iso()
                    if new_state:
                        self.keep_version(r)
                elif table == "account_settings":
                    self.set_settings(r, b)
                elif table == "organizations":
                    if not manager(r["id"]):
                        continue
                    nv = {k: v for k, v in b.items() if k in ("name", "country", "vat_number", "require_mfa")}
                    if "name" in nv and not 2 <= len(str(nv["name"]).strip()) <= 120 or nv.get("country") and not re.fullmatch(r"[A-Z]{2}", nv["country"]) \
                            or nv.get("vat_number") and not re.fullmatch(r"[A-Z]{2}[A-Z0-9]{2,13}", nv["vat_number"]):
                        return self.pg(400, "23514", "new row violates check constraint")
                    r.update(nv)
                elif table == "organization_members":
                    me_owner = role(r["org_id"]) == "owner"
                    if not (manager(r["org_id"]) and (r["role"] != "owner" or me_owner)):
                        continue
                    if b.get("role") == "owner" and not me_owner:
                        return self.pg(403, "42501", "new row violates row-level security policy")
                    if r["role"] == "owner" and b.get("role") != "owner" and len(owners(r["org_id"])) <= 1:
                        return self.pg(400, "P0001", "a company needs an owner: make someone else owner first, or delete the company")
                    if b.get("role") not in (("member", "commenter") if host(r["org_id"]) else ("owner", "admin", "member", "viewer")):
                        return self.pg(403, "42501", "a guest can comment or edit")
                    else:
                        r["role"] = b["role"]
                else:
                    continue
                r["updated_at"] = now_iso()
                changed.append(r)
            return shape(changed) if "return=representation" in prefer else self.reply(204)
        if method == "POST":
            if table == "work_notes":
                b = self.body()
                org = (rows.get(b.get("work_id")) or {}).get("org_id")
                if not org or not (writer(org) or role(org) == "commenter" and org_ok(org)) or not saving:
                    return self.pg(403, "42501", "notes belong to company work")
                n = {"id": str(uuid.uuid4()), "work_id": b["work_id"], "org_id": org, "body": b.get("body"), "written_by": uid, "created_at": now_iso()}
                notes[n["id"]] = n
                return shape([n])
            if table == "organization_keys":
                b = self.body()
                org, gen = b.get("org_id"), b.get("generation")
                if not manager(org):
                    return self.pg(403, "42501", "only owners and admins set the company key")
                if gen != 1 + max([k["generation"] for k in keys.values() if k["org_id"] == org], default=0):
                    return self.pg(400, "P0001", "the company key was changed meanwhile")
                k = {"org_id": org, "generation": gen, "wrapped": b.get("wrapped"), "host_box": b.get("host_box"), "created_by": uid, "created_at": now_iso()}
                keys[f"{org}:{gen}"] = k
                return shape([k])
            if table not in ("saved_work", "account_settings"):
                return self.pg(403, "42501", "new row violates row-level security policy")
            b = self.body()
            items = b if isinstance(b, list) else [b]
            out = []
            for item in items:
                if item.get("user_id", uid) != uid:
                    return self.pg(403, "42501", "new row violates row-level security policy")
                if table == "account_settings":
                    r = settings.setdefault(uid, {"user_id": uid, "save_to_account": False, "consented_at": None, "imported_at": None,
                                                  "news_opt_in": False, "news_consented_at": None})
                    self.set_settings(r, item)
                    r["updated_at"] = now_iso()
                    saving = r["save_to_account"]
                    out.append(r)
                    continue
                org = item.get("org_id")
                if not saving or (org and not writer(org)):
                    return self.pg(403, "42501", "new row violates row-level security policy")
                if item.get("tool") not in TOOLS or not 1 <= len(str(item.get("name", ""))) <= 120 or len(json.dumps(item.get("data"))) > 1048576:
                    return self.pg(400, "23514", "new row violates check constraint")
                same = next((r for r in rows.values() if r["user_id"] == uid and r["tool"] == item["tool"] and item.get("client_id")
                             and r["client_id"] == item.get("client_id")), None)
                if same and "merge-duplicates" in prefer:
                    same.update({k: item[k] for k in ("name", "data", "format_version") if k in item})
                    same["revision"] += 1
                    same["updated_at"] = now_iso()
                    out.append(same)
                    continue
                if same:
                    return self.pg(409, "23505", "duplicate key value violates unique constraint")
                if org is None and sum(1 for r in rows.values() if r["user_id"] == uid and r.get("org_id") is None) >= 500:
                    return self.pg(400, "P0001", "account full: at most 500 saved items")
                if org and host(org) and item["tool"] != "coating":
                    return self.pg(400, "22023", "a project holds coatings only")
                if org and sum(1 for r in rows.values() if r.get("org_id") == org) >= 2000:
                    return self.pg(400, "P0001", "company full: at most 2000 saved items")
                r = {"id": str(uuid.uuid4()), "user_id": uid, "tool": item["tool"], "name": item["name"], "data": item.get("data"),
                     "format_version": item.get("format_version", 1), "client_id": item.get("client_id"), "revision": 1,
                     "created_at": now_iso(), "updated_at": now_iso(), "org_id": org, "saved_by": uid, "updated_by": uid}
                rows[r["id"]] = r
                self.keep_version(r)
                out.append(r)
            return shape(out) if "return=representation" in prefer else self.reply(201)
        self.pg(405, "PGRST", "method not allowed")

    @staticmethod
    def keep_version(r):
        """Like the saved_work_keep_version trigger."""
        if not r.get("org_id") or r["tool"] != "coating":
            return
        number = 1 + max([v["number"] for v in versions.values() if v["work_id"] == r["id"]], default=0)
        versions[f"{r['id']}:{number}"] = {"work_id": r["id"], "number": number, "org_id": r["org_id"], "data": r["data"],
                                           "format_version": r["format_version"], "saved_by": r["updated_by"], "saved_at": r["updated_at"]}
        versions.pop(f"{r['id']}:{number - 30}", None)

    @staticmethod
    def drop_item(item):
        rows.pop(item, None)
        for d in (versions, notes):
            for k in [k for k, x in d.items() if x["work_id"] == item]:
                del d[k]

    def drop_org(self, org):
        for p in [p for p, o in orgs.items() if o.get("host_id") == org]:
            self.drop_org(p)
        for k in [k for k, x in keys.items() if x["org_id"] == org]:
            del keys[k]
        orgs.pop(org, None)
        for k in [k for k, m in members.items() if m["org_id"] == org]:
            del members[k]
        for k in [k for k, i in invites.items() if i["org_id"] == org]:
            del invites[k]
        for k in [k for k, r in rows.items() if r.get("org_id") == org]:
            self.drop_item(k)

    @staticmethod
    def set_settings(r, new):
        """Like the account_settings_rules trigger: the server sets the consent times."""
        if new.get("save_to_account") and not r["save_to_account"]:
            r["consented_at"] = now_iso()
        if "news_opt_in" in new and bool(new["news_opt_in"]) != r["news_opt_in"]:
            r["news_consented_at"] = now_iso() if new["news_opt_in"] else None
        r.update({k: v for k, v in new.items() if k in ("save_to_account", "imported_at", "news_opt_in")})

    def rpc(self, fn, b, c, uid, role, org_ok, manager, owners):
        u = users[uid]
        if fn == "create_organization":
            name = str(b.get("p_name") or "").strip()
            country = (b.get("p_country") or "").strip().upper() or None
            vat = (b.get("p_vat") or "").replace(" ", "").upper() or None
            if sum(1 for o in orgs.values() if o["created_by"] == uid and not o["host_id"]) >= 10:
                return self.pg(400, "P0001", "at most 10 companies per person")
            if not 2 <= len(name) <= 120 or country and not re.fullmatch(r"[A-Z]{2}", country) or vat and not re.fullmatch(r"[A-Z]{2}[A-Z0-9]{2,13}", vat):
                return self.pg(400, "23514", "new row violates check constraint")
            oid = str(uuid.uuid4())
            orgs[oid] = {"id": oid, "name": name, "country": country, "vat_number": vat, "require_mfa": False, "host_id": None, "created_by": uid,
                         "created_at": now_iso(), "updated_at": now_iso()}
            members[f"{oid}:{uid}"] = {"org_id": oid, "user_id": uid, "role": "owner", "email": u["email"], "joined_at": now_iso()}
            return self.reply(200, oid)
        host = lambda org: (orgs.get(org) or {}).get("host_id")
        if fn == "create_project":
            org, name = b.get("p_host"), str(b.get("p_name") or "").strip()
            if not manager(org) or host(org):
                return self.pg(403, "42501", "only owners and admins share a project")
            if not 2 <= len(name) <= 120:
                return self.pg(400, "23514", "new row violates check constraint")
            pid = str(uuid.uuid4())
            orgs[pid] = {"id": pid, "name": name, "country": None, "vat_number": None, "require_mfa": False, "host_id": org, "created_by": uid,
                         "created_at": now_iso(), "updated_at": now_iso()}
            return self.reply(200, pid)
        if fn == "my_projects":
            return self.reply(200, sorted(({"id": p["id"], "name": p["name"], "host_id": p["host_id"], "host_name": orgs[p["host_id"]]["name"], "role": role(p["id"]),
                                            "guest": f"{p['host_id']}:{uid}" not in members, "created_at": p["created_at"]}
                                           for p in orgs.values() if p["host_id"] and role(p["id"]) and org_ok(p["id"])), key=lambda p: p["name"].lower()))
        if fn == "project_people":
            p = b.get("p_project")
            h = host(p)
            if not h or not role(p) or not org_ok(p):
                return self.reply(200, [])
            did = {orgs[p]["created_by"]} | {r[k] for r in rows.values() if r.get("org_id") == p for k in ("user_id", "saved_by", "updated_by")} \
                | {v["saved_by"] for v in versions.values() if v["org_id"] == p} | {n["written_by"] for n in notes.values() if n["org_id"] == p}
            inside = f"{h}:{uid}" in members
            out = [{"user_id": m["user_id"], "email": m["email"], "role": m["role"], "company": orgs[h]["name"], "guest": False}
                   for m in members.values() if m["org_id"] == h and (inside or m["user_id"] in did)]
            out += [{"user_id": m["user_id"], "email": m["email"], "role": m["role"], "company": m["company"], "guest": True}
                    for m in members.values() if m["org_id"] == p and f"{h}:{m['user_id']}" not in members]
            return self.reply(200, out)
        if fn == "create_invite":
            org = b.get("p_org")
            if not manager(org):
                return self.pg(403, "42501", "only owners and admins invite")
            firm = str(b.get("p_company") or "").strip() or None
            if host(org) and not firm:
                return self.pg(400, "22023", "name the company of the guest")
            if b.get("p_role") not in (("member", "commenter") if host(org) else ("admin", "member", "viewer")) or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", str(b.get("p_email") or "")):
                return self.pg(400, "22023", "unknown role or not an email address")
            secret = secrets.token_hex(32)
            iid = str(uuid.uuid4())
            invites[iid] = {"id": iid, "org_id": org, "email": b["p_email"].strip().lower(), "role": b["p_role"], "company": firm if host(org) else None,
                            "token_hash": hashlib.sha256(secret.encode()).hexdigest(), "invited_by": uid, "created_at": now_iso(),
                            "expires_at": datetime.fromtimestamp(time.time() + 7 * 86400, timezone.utc).isoformat(), "accepted_at": None}
            return self.reply(200, secret)
        if fn == "accept_invite":
            h = hashlib.sha256(str(b.get("p_secret") or "").encode()).hexdigest()
            inv = next((i for i in invites.values() if i["token_hash"] == h), None)
            if not inv or inv["accepted_at"] or inv["expires_at"] <= now_iso():
                return self.pg(400, "P0001", "this invitation is not valid: it may have expired or been used")
            if not u["confirmed"] or u["email"].lower() != inv["email"]:
                return self.pg(403, "42501", "this invitation is for another email address")
            if f"{host(inv['org_id'])}:{uid}" not in members:
                members.setdefault(f"{inv['org_id']}:{uid}", {"org_id": inv["org_id"], "user_id": uid, "role": inv["role"], "company": inv["company"], "email": u["email"].lower(), "joined_at": now_iso()})
            inv["accepted_at"] = now_iso()
            return self.reply(200, inv["org_id"])
        if fn == "delete_my_account":
            if max((m["timestamp"] for m in c.get("amr", [])), default=0) < time.time() - 600:
                return self.pg(403, "42501", "sign in again to delete the account")
            mine = [m for m in members.values() if m["user_id"] == uid]
            for m in mine:
                others = [x for x in members.values() if x["org_id"] == m["org_id"] and x["user_id"] != uid]
                if m["role"] == "owner" and others and not any(x["role"] == "owner" for x in others):
                    return self.pg(400, "P0001", "you are the last owner of a company with other members: make someone else owner first, or delete the company")
            for m in mine:
                others = [x for x in members.values() if x["org_id"] == m["org_id"] and x["user_id"] != uid]
                if not others and not host(m["org_id"]):
                    self.drop_org(m["org_id"])
                else:
                    top = host(m["org_id"]) or m["org_id"]
                    heir = next(x["user_id"] for x in members.values() if x["org_id"] == top and x["role"] == "owner" and x["user_id"] != uid)
                    for r in rows.values():
                        if r.get("org_id") == m["org_id"] and r["user_id"] == uid:
                            r["user_id"], r["saved_by"] = heir, None
                    members.pop(f"{m['org_id']}:{uid}", None)
            for r in rows.values():
                if r.get("updated_by") == uid:
                    r["updated_by"] = None
            for d, field in ((versions, "saved_by"), (notes, "written_by"), (keys, "created_by")):
                for x in d.values():
                    if x[field] == uid:
                        x[field] = None
            users.pop(uid)
            by_email.pop(u["email"], None)
            settings.pop(uid, None)
            for rid in [rid for rid, r in rows.items() if r["user_id"] == uid]:
                del rows[rid]
            return self.reply(204)
        return self.pg(404, "PGRST202", "function not found")


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else PORT
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Accounts mock on http://127.0.0.1:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
