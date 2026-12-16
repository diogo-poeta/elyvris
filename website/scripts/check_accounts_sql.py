"""Run the accounts migration and its tests on a throwaway local PostgreSQL.

  python website/scripts/check_accounts_sql.py

Needs the PostgreSQL server programs (initdb, pg_ctl, psql; version 14 or newer). The database lives
in a temporary folder and is removed at the end. A small stand-in for Supabase's auth schema
(supabase/tests/auth-stub.sql) replaces the real one, so this checks our SQL, not Supabase itself.
"""
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SQL = ROOT / "supabase"


def find(program):
    found = shutil.which(program)
    if found:
        return found
    for folder in sorted(glob.glob("/usr/lib/postgresql/*/bin"), reverse=True):
        if os.path.exists(os.path.join(folder, program)):
            return os.path.join(folder, program)
    return None


def main():
    tools = {p: find(p) for p in ("initdb", "pg_ctl", "psql")}
    if not all(tools.values()):
        print(json.dumps({"status": "skipped", "reason": "PostgreSQL server programs not found"}))
        return 0
    # PostgreSQL refuses to run as root; use the "postgres" or "nobody" account then.
    prefix = []
    if hasattr(os, "geteuid") and os.geteuid() == 0:
        user = next((u for u in ("postgres", "nobody") if subprocess.run(["id", u], capture_output=True).returncode == 0), None)
        if not user:
            print(json.dumps({"status": "skipped", "reason": "running as root and no other account to run PostgreSQL"}))
            return 0
        prefix = ["runuser", "-u", user, "--"]
    work = tempfile.mkdtemp(prefix="elyvris-sql-")
    os.chmod(work, 0o777)
    data, sock = os.path.join(work, "data"), work
    run = lambda args, **kw: subprocess.run(prefix + args, capture_output=True, text=True, **kw)
    try:
        r = run([tools["initdb"], "-D", data, "-U", "postgres", "-A", "trust", "--no-sync"])
        if r.returncode:
            print(r.stdout, r.stderr)
            return 1
        r = run([tools["pg_ctl"], "-D", data, "-w", "-o", f"-k {sock} -c listen_addresses=''", "-l", os.path.join(work, "log"), "start"])
        if r.returncode:
            print(r.stdout, r.stderr)
            return 1
        try:
            files = [SQL / "tests" / "auth-stub.sql", *sorted((SQL / "migrations").glob("*.sql")),
                     *sorted(f for f in (SQL / "tests").glob("*.sql") if f.name != "auth-stub.sql")]
            notices = []
            for f in files:
                text = f.read_text(encoding="utf-8")
                r = run([tools["psql"], "-h", sock, "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-f", "-"], input=text)
                notices += [line.split("NOTICE:", 1)[1].strip() for line in r.stderr.splitlines() if "NOTICE:" in line]
                if r.returncode:
                    print("\n".join(notices))
                    print(f"FAILED in {f.relative_to(ROOT)}:\n{r.stderr.strip()}")
                    return 1
            passed = [n for n in notices if n.startswith("ok:")]
            print(json.dumps({"status": "passed", "check": "accounts SQL: RLS, opt-in, two-factor, limits, deletion, companies", "tests": len(passed)}))
            for n in passed:
                print("  " + n)
            return 0
        finally:
            run([tools["pg_ctl"], "-D", data, "-m", "immediate", "stop"])
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
