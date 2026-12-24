"""Put the public settings of the Elyvris accounts project into the site, in one step.

  python website/scripts/set_accounts_project.py --url https://<ref>.supabase.co --key sb_publishable_... --turnstile 0x4AAAA...

Writes website/account-config.js and adds the project URL to the security policy (connect-src) of
every page that talks to the accounts project. Only PUBLIC values are accepted: it refuses anything
that looks like a secret key, a service_role key or a Turnstile secret.
"""
import argparse
import re
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
PAGES = ["account.html", "coating-report.html", "studio.html", "coating.html", "atlas.html", "notes.html", "play.html", "team.html"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True, help="Project URL, https://<ref>.supabase.co")
    ap.add_argument("--key", required=True, help="Publishable key, sb_publishable_...")
    ap.add_argument("--turnstile", default="", help="Cloudflare Turnstile SITE key (not the secret key)")
    a = ap.parse_args()
    if not re.fullmatch(r"https://[a-z0-9]{20}\.supabase\.co", a.url):
        sys.exit("The URL must look like https://abcdefghijklmnopqrst.supabase.co")
    if a.url.endswith("soyrjjixmdwwtffqpccn.supabase.co"):
        sys.exit("That is the Grid project. Accounts use their own project (docs/ACCOUNTS-DESIGN.md).")
    if a.key.startswith(("sb_secret_", "eyJ")) or not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]{10,80}", a.key):
        sys.exit("Use the publishable key (sb_publishable_...). Never the secret or service_role key.")
    if a.turnstile and not re.fullmatch(r"0x4[A-Za-z0-9_-]{15,28}", a.turnstile):
        sys.exit("That does not look like a Turnstile SITE key (0x4..., about 24 characters). Never the secret key.")

    config = SITE / "account-config.js"
    text = config.read_text(encoding="utf-8")
    line = f"  const PROJECT = {{ url: '{a.url}', key: '{a.key}', turnstile: '{a.turnstile}' }};"
    text, n = re.subn(r"^  const PROJECT = \{.*\};$", line, text, flags=re.M)
    if n != 1:
        sys.exit("account-config.js: the PROJECT line was not found")
    config.write_text(text, encoding="utf-8")

    for name in PAGES:
        page = SITE / name
        html = page.read_text(encoding="utf-8")

        def fix(m):
            parts = [p for p in m.group(1).split() if not re.fullmatch(r"https://[a-z0-9]{20}\.supabase\.co", p)
                     or p == a.url or (name == "play.html" and p == "https://soyrjjixmdwwtffqpccn.supabase.co")]
            if a.url not in parts:
                parts.append(a.url)
            return "connect-src " + " ".join(parts) + ";"
        html, n = re.subn(r"connect-src ([^;]*);", fix, html, count=1)
        if n != 1:
            sys.exit(f"{name}: no connect-src in its security policy")
        page.write_bytes(html.encode("utf-8"))
    print(f"Accounts project set: {a.url}. Run the checks, then commit account-config.js and the pages.")


if __name__ == "__main__":
    main()
