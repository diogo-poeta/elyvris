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
            for d in (users, by_email, refresh, codes, mail, challenges, settings, rows):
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
        if provider not in ("google", "github"):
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
        if table == "rpc/delete_my_account" and method == "POST":
            if not mfa_ok(c):
                return self.pg(403, "42501", "two-factor needed")
            if max((m["timestamp"] for m in c.get("amr", [])), default=0) < time.time() - 600:
                return self.pg(403, "42501", "sign in again to delete the account")
            u = users.pop(uid)
            by_email.pop(u["email"], None)
            settings.pop(uid, None)
            for rid in [rid for rid, r in rows.items() if r["user_id"] == uid]:
                del rows[rid]
            return self.reply(204)
        if table not in ("saved_work", "account_settings"):
            return self.pg(404, "42P01", "relation does not exist")
        if not mfa_ok(c):   # the restrictive two-factor policy: nothing is visible
            return self.reply(200, [] if method == "GET" else None) if method in ("GET", "PATCH", "DELETE") else self.pg(403, "42501", "new row violates row-level security policy")
        prefer = self.headers.get("Prefer", "")
        single = "vnd.pgrst.object" in self.headers.get("Accept", "")
        cols = [x for x in q.get("select", "*").split(",") if x]
        filters = {k: v for k, v in q.items() if k not in ("select", "order", "limit", "on_conflict", "columns")}

        def visible():
            data = settings if table == "account_settings" else rows
            out = [r for r in data.values() if r["user_id"] == uid]
            for k, v in filters.items():
                op, _, val = v.partition(".")
                if op != "eq":
                    return None
                out = [r for r in out if str(r.get(k)).lower() == val.lower()]
            return out

        def shape(found):
            found = [{k: r[k] for k in r if cols == ["*"] or k in cols} for r in found]
            if "order" in q:
                key, _, way = q["order"].partition(".")
                found.sort(key=lambda r: r.get(key) or "", reverse=way.startswith("desc"))
            if single:
                if len(found) != 1:
                    return self.pg(406, "PGRST116", "JSON object requested, multiple (or no) rows returned")
                return self.reply(200, found[0])
            return self.reply(200, found)

        saving = settings.get(uid, {}).get("save_to_account")
        if method == "GET":
            found = visible()
            if found is None:
                return self.pg(400, "PGRST100", "unsupported filter")
            return shape(found)
        if method == "DELETE":
            for r in visible() or []:
                (settings if table == "account_settings" else rows).pop(r["user_id"] if table == "account_settings" else r["id"], None)
            return self.reply(204)
        if method == "PATCH":
            b = self.body()
            found = visible() or []
            if table == "saved_work" and found and not saving:
                return self.pg(403, "42501", "new row violates row-level security policy")
            for r in found:
                if b.get("user_id", uid) != uid or b.get("tool", r.get("tool")) != r.get("tool"):
                    return self.pg(403, "42501", "owner, id, tool and creation time cannot change")
                r.update({k: v for k, v in b.items() if k in ("name", "data", "format_version", "save_to_account", "imported_at")})
                if table == "saved_work":
                    r["revision"] += 1
                r["updated_at"] = now_iso()
            return shape(found) if "return=representation" in prefer else self.reply(204)
        if method == "POST":
            b = self.body()
            items = b if isinstance(b, list) else [b]
            out = []
            for item in items:
                if item.get("user_id", uid) != uid:
                    return self.pg(403, "42501", "new row violates row-level security policy")
                if table == "account_settings":
                    r = settings.setdefault(uid, {"user_id": uid, "save_to_account": False, "consented_at": None, "imported_at": None})
                    if item.get("save_to_account") and not r["save_to_account"]:
                        r["consented_at"] = now_iso()
                    r.update({k: v for k, v in item.items() if k in ("save_to_account", "imported_at")})
                    r["updated_at"] = now_iso()
                    saving = r["save_to_account"]
                    out.append(r)
                    continue
                if not saving:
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
                if sum(1 for r in rows.values() if r["user_id"] == uid) >= 500:
                    return self.pg(400, "P0001", "account full: at most 500 saved items")
                r = {"id": str(uuid.uuid4()), "user_id": uid, "tool": item["tool"], "name": item["name"], "data": item.get("data"),
                     "format_version": item.get("format_version", 1), "client_id": item.get("client_id"), "revision": 1,
                     "created_at": now_iso(), "updated_at": now_iso()}
                rows[r["id"]] = r
                out.append(r)
            return shape(out) if "return=representation" in prefer else self.reply(201)
        self.pg(405, "PGRST", "method not allowed")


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
