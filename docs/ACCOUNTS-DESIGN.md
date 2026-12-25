# User accounts: design

## Account behaviour on 16 December 2026

This section describes the release configuration. Sections 1–11 record the original design, including alternatives and tests proposed before deployment. Sections 12–14 document implementation changes and rollout. For database permissions, see the [SQL migrations](../supabase/migrations/).

- The public tools retain their local drafts. The hosted download, copy and print controls check the user's session with Supabase and require the second factor when enrolled. This is a product restriction. Public client code, browser printing, taking screenshots, copying text and using the MIT code independently remain possible. Research publications and the separate Grid have no new restrictions.
- The GitHub OAuth app is registered for the exact Supabase callback. The account page reads the enabled providers from the public Auth settings. GitHub is enabled in Supabase. The site URL and the only allowed redirect both point to `https://diogo-poeta.github.io/elyvris/account.html`. The production authorization request was checked up to GitHub and asks only for `user:email` by default. Verify a complete sign-in and export once the release is available there. Only GitHub is shown on the site. The email endpoint was enabled in Supabase at the time of this check, with email confirmation required. Hiding the password form does not disable that endpoint.
- Email requires working external SMTP, confirmation, reset templates, server-side Turnstile, and a tested password policy. Only then change `emailReady` in `website/account-config.js` to true. Enable `linkingReady` only after configuring and testing manual linking. Local test doubles enable both. GitHub stars are an optional link. The app never requests starring permissions, enumerates stars or publishes a user list.
- The hosted interface encrypts the content of each personal or company save before transport. Imports make new snapshots with neutral file labels. Account exports contain the encrypted records, while individual tool exports produce regular local files. The 1 MB limit includes the ciphertext and base64 encoding. Existing unencrypted records do not open automatically.
- The database administrator still has access to identifiers, account and company details, member and invited email addresses, file labels, tool type, size and timestamps. Local drafts, readable downloads and copied design URLs can be sensitive. The design travels in the URL fragment during sign-in. A malicious script on this origin or a compromised site deployment could access inputs and unencrypted work. This design does not protect against that threat.
- Each save uses a separate work passphrase supplied by the user. For company files, members must share it outside Elyvris. Removing a member cannot revoke copies or keys they already hold. Use a fresh passphrase for new files and re-save shared content after a membership change.

### Encrypted work format 1

`website/account-crypto.js` derives a non-exportable AES-256-GCM key from the NFC-normalised UTF-8 work passphrase using PBKDF2-HMAC-SHA-256 (600,000 iterations) with a random 16-byte salt per save or import batch. Each file gets a random 12-byte IV and a 128-bit authentication tag. Authenticated data is the UTF-8 JSON array `["elyvris-work",1,tool,scope]`. Scope is `user:<account-id>` for personal files or `org:<company-id>` for shared files. The app does not persist the passphrase or derived key.

The JSON export can be read independently using the same module's `decrypt(row.data, row.tool, scope, phrase)` in a trusted local environment with Web Crypto. It returns the original parsed object. A lost passphrase cannot be recovered through sign-in or password reset.

References include [Web Crypto AES-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams), [OWASP password-based key derivation](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [GitHub sign-in with Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-github), [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and [GitHub acceptable use](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies#4-spam-and-inauthentic-activity-on-github).

## 1. Original proposal

Anyone can create an Elyvris account with Google, with GitHub, or with an email address and a password. A signed-in person can choose to save their work to the account (Studio projects, coating designs, Atlas views and Notes) and open it on any device.

Local drafts remain available without signing in. The release added a separate sign-in requirement for hosted exports. Uploading work requires an explicit save.

The Grid (`play.html`) is not part of this. It keeps its own invitation-only accounts in its own Supabase project, unchanged.

## 2. Decisions

### 2.1 Supabase Auth

GitHub Pages serves static files. Supabase Auth handles OAuth with PKCE, confirmation emails, TOTP, rate limits and session rotation. Provider availability depends on the project configuration.

### 2.2 A new Supabase project in the EU, separate from the Grid

The Grid uses invite codes and account identifiers under `grid.elyvris.invalid` (`grid-config.js`, `grid-api.js`). Its database policies live outside this repository.

Recommendation: create a second project, "elyvris-accounts", in an EU region (Frankfurt, `eu-central-1`). Reasons:

1. Open sign-up in the Grid project would turn every member of the public into an `authenticated` user of the Grid database. Any Grid policy or function that checks only "is signed in" (rather than "is this row's owner" or "is an invited member") would then be open to them. I cannot rule that out without the Grid SQL.
2. The Grid's sign-up hook that requires an invite would block public sign-ups, or would have to be weakened.
3. Creating the account project in Frankfurt allowed the data region to be selected independently of the Grid.
4. Separate projects keep separate keys, rate limits, logs and a separate blast radius.

Cost of this choice: two projects to look after, and a person who is both a Grid member and an Elyvris account holder has two separate logins. On the free plan Supabase allows two active projects per organisation (fact as of my knowledge; the owner should confirm on the billing page), so the Grid and the accounts project together use that allowance.

### 2.3 The official Supabase client, kept in the repository

The site has no build step and its security policy allows scripts only from its own address. The official `@supabase/supabase-js` v2 UMD build will be copied into `website/vendor/` at a pinned version (at least two weeks old when chosen), with its SHA-256 written in a check so an unnoticed change fails CI. No script is loaded from a CDN.

People who never sign in never download it: the header loads only a small `account-menu.js` (a few kB, no network calls). The Supabase client is loaded by `account.html`, and on tool pages only when a session already exists in this browser.

Extending `grid-api.js` would require maintaining separate implementations of PKCE, MFA and token rotation.

### 2.4 Cloudflare Turnstile as the CAPTCHA

The account page allows the Turnstile script from `https://challenges.cloudflare.com`. The privacy notice describes the third-party request when the widget loads.

## 3. Architecture

```
Browser (GitHub Pages, static)                 Supabase project "elyvris-accounts" (EU)
---------------------------------              ----------------------------------------
account.html + account.js  ── PKCE OAuth ──►   Auth (GoTrue) ── Google / GitHub OAuth
   └─ vendor/supabase.js   ── email+password►   │   CAPTCHA check (Turnstile secret, server side)
   └─ Turnstile widget (account page only)      │   rate limits, MFA, refresh-token rotation
tool pages + account-menu.js                    ▼
   └─ account-store.js (lazy) ── REST (JWT) ─►  Postgres: saved_work, account_settings
                                                 Row Level Security on every table
```

Only the project URL, the publishable key (`sb_publishable_...`) and the Turnstile site key are in the repository (`website/account-config.js`). They are public by design. The secret key, the service_role key, the Turnstile secret, the OAuth client secrets and the SMTP password live only in the Supabase and provider dashboards. `check-private-data.py` already rejects `sb_secret_` keys and JWTs; stage 2 extends it to reject Turnstile secret keys (`0x4AAAA...` with a secret length) and Google client secrets (`GOCSPX-`).

New files (stage 2): `account.html`, `account.js`, `account.css`, `account-config.js`, `account-menu.js`, `account-store.js`, `privacy.html`, `vendor/supabase.js`, `supabase/migrations/*.sql`, `supabase/tests/*.sql`, `website/scripts/check-accounts.mjs` and a browser check.

## 4. Data model, SQL and Row Level Security

Two tables. No profile table, no display names, no avatars: the account holds the person's work and nothing else. The email address and linked identities stay in Supabase's own `auth` schema.

```sql
-- supabase/migrations/20261215000000_accounts.sql

create table public.saved_work (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tool           text not null check (tool in ('studio', 'coating', 'atlas', 'notes')),
  name           text not null check (char_length(name) between 1 and 120),
  data           jsonb not null check (pg_column_size(data) <= 1048576),   -- 1 MB per item
  format_version integer not null default 1 check (format_version between 1 and 1000),
  client_id      text check (char_length(client_id) <= 80),                -- local id, makes import repeatable
  revision       integer not null default 1,                               -- optimistic concurrency
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, tool, client_id)
);
create index saved_work_user_tool on public.saved_work (user_id, tool, updated_at desc);

create table public.account_settings (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  save_to_account  boolean not null default false,   -- the opt-in
  consented_at     timestamptz,                        -- when the person turned it on
  imported_at      timestamptz,                        -- when local work was last offered and copied
  updated_at       timestamptz not null default now()
);

alter table public.saved_work       enable row level security;
alter table public.account_settings enable row level security;
alter table public.saved_work       force row level security;
alter table public.account_settings force row level security;

-- Nobody but a signed-in person reaches these tables at all.
revoke all on public.saved_work, public.account_settings from anon, public;
grant select, insert, update, delete on public.saved_work to authenticated;
grant select, insert, update on public.account_settings to authenticated;

-- Each person reads and writes only their own rows. (select auth.uid()) is evaluated once per query.
create policy "own rows: read"   on public.saved_work for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: add"    on public.saved_work for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: change" on public.saved_work for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: remove" on public.saved_work for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own settings: read"   on public.account_settings for select to authenticated using ((select auth.uid()) = user_id);
create policy "own settings: add"    on public.account_settings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own settings: change" on public.account_settings for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Saving work needs the opt-in to be on.
create policy "only after opt-in" on public.saved_work as restrictive for insert to authenticated
  with check (exists (select 1 from public.account_settings s where s.user_id = (select auth.uid()) and s.save_to_account));

-- A person who has turned on two-factor must have passed it (aal2) before touching their data.
create policy "two-factor when enrolled" on public.saved_work as restrictive to authenticated
  using (array[(select auth.jwt() ->> 'aal')] <@ (
    select case when count(*) > 0 then array['aal2'] else array['aal1', 'aal2'] end
    from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified'));
create policy "two-factor when enrolled" on public.account_settings as restrictive to authenticated
  using (array[(select auth.jwt() ->> 'aal')] <@ (
    select case when count(*) > 0 then array['aal2'] else array['aal1', 'aal2'] end
    from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified'));
```

Server-side rules in a trigger, so a modified client cannot get round them:

```sql
create or replace function public.saved_work_rules() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id or new.id <> old.id or new.created_at <> old.created_at then
      raise exception 'owner, id and creation time cannot change';
    end if;
    new.revision := old.revision + 1;
  else
    new.revision := 1;
    new.created_at := now();
    -- At most 500 items per person (about 500 MB at the 1 MB item limit in the worst case).
    if (select count(*) from public.saved_work w where w.user_id = new.user_id) >= 500 then
      raise exception 'account full: at most 500 saved items' using errcode = 'P0001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger saved_work_rules before insert or update on public.saved_work
  for each row execute function public.saved_work_rules();
```

Saving uses the revision as a guard: `PATCH ... ?id=eq.X&revision=eq.N`. If another device saved first, no row matches and the page offers "Keep both" or "Replace the account copy".

Account deletion runs in the database, so no secret key is needed anywhere:

```sql
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
declare signed_in_at bigint;
begin
  if uid is null then raise exception 'not signed in'; end if;
  -- The most recent sign-in method in this session must be under 10 minutes old.
  select max((m ->> 'timestamp')::bigint) into signed_in_at
    from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m;
  if signed_in_at is null or signed_in_at < extract(epoch from now()) - 600 then
    raise exception 'sign in again to delete the account' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;   -- saved_work and account_settings go with it (on delete cascade)
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
```

Test the `amr` timestamp for password, OAuth and TOTP sessions against the live provider. A refreshed `iat` cannot establish when someone last entered a credential.

Data export needs no special code: the signed-in page reads the person's own rows (RLS allows only those) and their account details from `/auth/v1/user`, and downloads one JSON file.

SQL tests (`supabase/tests/accounts.sql`, run with the Supabase CLI against a local or branch database): user A cannot read, change or delete B's rows; `anon` reads nothing; an insert with someone else's `user_id` fails; an insert without opt-in fails; an aal1 session of a user with TOTP reads nothing; changing `user_id` fails; the 501st item and a 1.1 MB item fail; `delete_my_account` removes the user's rows and refuses an old session. A static check in `website/scripts` also fails if any `create table` in a migration lacks `enable row level security` and a policy.

## 5. Sign-in flows

All flows live on one page, `account.html`. Tool pages link to it with `?next=<page>`.

**Google and GitHub.** The page calls `signInWithOAuth({ provider, options: { redirectTo: 'https://diogo-poeta.github.io/elyvris/account.html' } })` with the client set to `flowType: 'pkce'`. The browser goes to Supabase, then to Google or GitHub, back to Supabase's callback, then to `account.html?code=...`. The page exchanges the code together with the verifier kept in this browser (`exchangeCodeForSession`), removes `code` from the address with `history.replaceState`, and returns to `next`. A stolen `code` is useless without the verifier. GitHub asks for the `user:email` scope only. OAuth providers do not need the CAPTCHA (Supabase does not apply it to OAuth; the provider's own protections apply).

**Email and password, sign-up.** Email, password, Turnstile, a one-line consent to the privacy notice. Supabase sends a confirmation email; the account cannot sign in until it is confirmed. If the address is already registered, Supabase answers as for a new address (no account enumeration), and the email says so.

**Email confirmation and password reset links.** The templates link to `account.html?token_hash=...&type=signup` (or `type=recovery`) and the page calls `verifyOtp({ token_hash, type })`. This works when the email is opened on another device (a plain PKCE link would not, because the verifier is in the first browser), and a mail scanner that only fetches the page does not use up the link because nothing happens without the page's script running.

**Email and password, sign-in.** Email, password, Turnstile. Errors are generic ("Email or password is wrong, or the email is not confirmed yet").

**Two-factor (TOTP), optional.** In Account settings: "Turn on two-factor" shows a QR code and the secret as text, and asks for one code to finish (`mfa.enroll`, `mfa.challenge`, `mfa.verify`). From then on, after the first step of any sign-in the page asks for a code before the session reaches `aal2`, and the restrictive RLS policies refuse data to an `aal1` session. Removing the factor needs a current `aal2` session. Recovery if the phone is lost: the owner removes the factor in the dashboard after checking identity by email; Supabase has no recovery codes for TOTP (fact as of my knowledge). Advice in the page: enrol two authenticator apps or keep the secret in a password manager.

**Forgot password.** Email plus Turnstile; the email links to the reset form. Setting a new password signs out other sessions (`signOut({ scope: 'others' })` right after).

**Sign out.** "Sign out" ends this browser's session (`scope: 'local'`). "Sign out everywhere" revokes every refresh token of the account (`scope: 'global'`); access tokens already issued stay valid until they expire (at most the JWT lifetime, proposed 15 minutes).

**Linking.** Supabase links a Google or GitHub identity to an existing account automatically when the provider gives the same, verified email. Account settings shows the linked identities and lets the person link another (manual linking) or unlink one, provided one way to sign in remains.

## 6. Security measures and how each will be verified

| Aim | Measure | How it is checked |
| --- | --- | --- |
| OAuth with PKCE | `flowType: 'pkce'`; implicit flow off | Browser check: the redirect URL carries `code_challenge` and `code_challenge_method=s256`; no tokens ever appear in the address |
| Confirmed emails | "Confirm email" on | Manual test on the live project (stage 2 checklist) |
| Strong passwords | Minimum 12 characters (dashboard), no forced character classes (follows NIST SP 800-63B); page shows the rule and refuses shorter passwords | Unit test of the page rule; live test that an 11-character password is refused by the server |
| Leaked passwords | Provider-side password screening where available | Check plan support before testing. Record unsupported configurations separately. |
| Two-factor | TOTP, optional; RLS requires aal2 once enrolled | SQL test (aal1 session of an enrolled user reads nothing); browser check of the enrol screen |
| CAPTCHA | Turnstile on sign-up, sign-in and password reset; enforced by Supabase, secret only in the dashboard | Live test that a request without a token is refused |
| Rate limits | Supabase Auth limits (section 8) | Values read back from the dashboard into the checklist |
| Each user sees only their rows | RLS on every table, `force row level security`, no grants to `anon`, restrictive opt-in and aal2 policies | SQL tests; static check that every table has RLS |
| Safe session storage | Session in `sessionStorage` by default (ends with the tab); "Keep me signed in on this device" puts it in `localStorage`. Refresh-token rotation with reuse detection on; JWT lifetime 15 minutes | Browser check: no token in `localStorage` unless the box is ticked; nothing in cookies |
| Sign out everywhere | `signOut({ scope: 'global' })` | Live test: a second browser's refresh fails after it |
| Strict CSP | See section 6.1 | `check-site.py` asserts the policy of every page |
| No open redirects | `next` accepted only from a fixed list of page names; Supabase redirect allow-list holds exact URLs, no wildcards | Unit tests with `//evil.example`, `https:evil`, `/\evil`, encoded forms |
| GDPR | Export as JSON, deletion in the page, privacy notice, EU region | Browser check of export; SQL test of deletion |
| No secrets in the repo | Only publishable keys; `check-private-data.py` extended | Runs on every pull request |

Other measures. `account.html` sets `<meta name="referrer" content="strict-origin">`, so other sites receive only the origin, never the path or the one-time `code`; the page also removes the code from the address as soon as it is used. All page text from the server or from saved work is written with `textContent`, never `innerHTML`. Saved work read from the account is validated by the same functions that read a project file today (`readProject` in Studio, `load` in Coatings and Atlas), so a tampered row is treated like an untrusted file. The account page refuses to show its forms when it is inside a frame (see the clickjacking risk below). The service worker only caches the Studio's own files and ignores other origins, so it never stores auth or data responses; this is checked.

### 6.1 Content Security Policy

GitHub Pages cannot send HTTP headers, so the policy stays in a `<meta>` tag, as today. Pages that do not use accounts keep exactly their current policy. Changes:

`account.html`:

```
default-src 'self'; script-src 'self' https://challenges.cloudflare.com;
frame-src https://challenges.cloudflare.com; connect-src 'self' https://<new-project>.supabase.co;
img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none';
base-uri 'none'; form-action 'none'; upgrade-insecure-requests
```

Studio, Coatings, Atlas (and Notes): `connect-src 'self' https://<new-project>.supabase.co`, nothing else added. No `'unsafe-inline'` or `'unsafe-eval'` for scripts anywhere. The TOTP QR code is an SVG `data:` image made by Supabase, which `img-src data:` already allows. Pending verification — whether the Turnstile widget also needs a `style-src` or `worker-src` entry; it will be tested at stage 2 and only the minimum added.

## 7. Privacy

What is stored, in the EU project: the email address; for Google or GitHub, the identity id, name and avatar URL that the provider returns (Supabase stores these in `auth.identities`; we do not show or use them); the time of creation and last sign-in; IP addresses in Supabase's auth logs (kept by Supabase for a limited time, which depends on the plan); the saved work; the opt-in time.

What is not stored: nothing about people without an account; no analytics; no tracking cookies.

Third parties: Supabase (database and auth; AWS in the chosen region; Supabase offers a data processing agreement with standard contractual clauses), Google or GitHub (only if the person chooses them), Cloudflare Turnstile (only on the account page), and the email provider used for SMTP. Speculation: hosting in Frankfurt keeps the data at rest in the EU, but Supabase support and some subprocessors may be outside the EU; the owner should read Supabase's subprocessor list before publishing the notice.

The [privacy notice](../website/privacy.html) describes retention, export, deletion and the contact for privacy requests.

**News by email (23 December 2026).** An optional choice on the account page, off by default and separate from saving. `account_settings.news_opt_in` holds the choice and `news_consented_at` the time, which the database sets and clears (`20261223000000_news_opt_in.sql`). Email only accounts where `news_opt_in` is true, read the list again before every sending, and tell people in each email how to stop. Name any email service in the privacy notice before using it. Apply the migration before publishing the page, because the page asks for the new columns.

## 8. What changes on each page

**Every page with the site header.** A "Sign in" link at the right of the header, pointing to `account.html?next=<this page>`. When signed in, the same place shows an account button with the first letter of the email; its menu: "My saved work", "Account", "Sign out". This comes from `account-menu.js`, which only reads whether a session exists in this browser. The Grid header is not changed.

**`account.html` (new).** Sign in, create account, forgot password, reset password, two-factor step; when signed in: the save-to-account switch with its explanation, saved work by tool (open, rename, delete), import of local work, linked sign-in methods, two-factor, change password, change email, sign out, sign out everywhere, download my data, delete my account.

**Studio.** Next to "Save project" and "Open project": "Save to account" and "Open from account" when signed in and opted in. The local save in `localStorage` keeps working as now. The help line "No account: your designs stay on this computer." becomes: "Without an account your designs stay on this computer. If you sign in and turn on saving to your account, only the projects you save there are sent to Elyvris's database in the EU."

**Coatings.** "Save to account" stores the design record (the same data as the share link) under a name; "Saved designs" lists them. The share link is unchanged.

**Atlas.** "Save view" stores the chosen spheres (the existing `#d=` state) under a name; a list opens them.

**Notes.** "Save notes to account" and "Restore from account", per note, beside the existing local saving. Proposed last, because Notes runs inside the Studio's frame as well as on its own page.

**Coating report, Research, case studies, home.** Only the header link.

**Grid.** Unchanged. Its separate accounts are mentioned in the privacy notice.

### 8.1 First sign-in: bringing local work into the account

Nothing moves without a click. After the first sign-in, if the person turns on saving, the page looks for local work in this browser (the Studio project in `localStorage`, notes in IndexedDB, and the current Coatings or Atlas link if the person came from one) and lists it with checkboxes: "Copy these to your account? They also stay in this browser." Each item carries a `client_id` derived from its local id, and the table's `unique (user_id, tool, client_id)` makes a repeated import update instead of duplicating. `imported_at` records that the offer was made, so it is not shown again on that device unless asked from Account settings.

Signing out never deletes local work. A checkbox at sign-out, off by default, "Also remove this browser's copies of my saved work", is offered for shared computers.

## 9. Administrator setup checklist

The following steps require administrative access to the relevant provider dashboards. They describe the original rollout.

**A. Supabase project**

1. Create the project "elyvris-accounts" in region Central EU (Frankfurt). Choose a strong database password and keep it in a password manager (never in the repository).
2. Project Settings, API: copy the Project URL and the publishable key into `website/account-config.js` (or send them to me; both are public). Do not copy the secret or service_role key anywhere.
3. SQL Editor: run `supabase/migrations/20261215000000_accounts.sql` (or `supabase db push` with the CLI). Then run `supabase/tests/accounts.sql` and check every test passes.
4. Authentication, Sign In / Providers, Email: enable; "Confirm email" on; "Secure email change" on; "Secure password change" on (asks for a recent sign-in); minimum password length 12; "Prevent use of leaked passwords" on (needs the Pro plan; if staying on the free plan, say so and the remaining-risks list keeps it).
5. Authentication, Sign In / Providers: turn off "Allow anonymous sign-ins", phone and magic-link sign-in. Keep "Allow new users to sign up" on.
6. Authentication, URL Configuration: Site URL `https://diogo-poeta.github.io/elyvris/account.html`. Redirect URLs: exactly `https://diogo-poeta.github.io/elyvris/account.html`. For local testing use a separate development project with `http://localhost:8000/account.html`, rather than adding localhost to production.
7. Authentication, Sessions: refresh-token rotation on (default), reuse interval 10 s (default). JWT expiry (Project Settings, JWT or Auth settings): 900 s. Pending verification — inactivity timeout and "single session per user" are Pro features.
8. Authentication, Multi-Factor: TOTP enabled (on by default).
9. Authentication, Attack Protection: CAPTCHA on, provider Cloudflare Turnstile, paste the Turnstile secret key (step D2).
10. Authentication, Rate Limits: proposed values, emails sent 30 per hour (needs custom SMTP, step E), sign-ups and sign-ins 30 per 5 minutes per IP, token refreshes 150 per 5 minutes per IP, token verifications 30 per 5 minutes per IP. Write down the values actually set.
11. Authentication, Emails, Templates: set the templates in step F.

**B. Google Cloud OAuth client**

1. Google Cloud Console, new project "Elyvris accounts". OAuth consent screen: external, app name "Elyvris", support email (public contact address), authorised domain `supabase.co` and `github.io`, scopes `openid`, `email`, `profile` only. Privacy policy URL `https://diogo-poeta.github.io/elyvris/privacy.html`.
2. Credentials, OAuth client ID, type Web application. Authorised JavaScript origins: `https://diogo-poeta.github.io`. Authorised redirect URI: `https://<new-project>.supabase.co/auth/v1/callback`.
3. Paste the client ID and secret in Supabase, Authentication, Providers, Google. The secret goes only there.
4. Publish the consent screen (from "Testing" to "In production"), otherwise only test users can sign in. With only these scopes, Google usually does not require verification; uncertain, Google decides.

**C. GitHub OAuth app**

1. GitHub, Settings, Developer settings, OAuth Apps, New. Name "Elyvris", homepage `https://diogo-poeta.github.io/elyvris/`, callback `https://<new-project>.supabase.co/auth/v1/callback`. Do not enable device flow.
2. Generate a client secret; paste the client ID and secret in Supabase, Authentication, Providers, GitHub.

**D. Cloudflare Turnstile**

1. Cloudflare dashboard, Turnstile, add a widget: hostname `diogo-poeta.github.io` (and `localhost` only on a separate development widget), mode "Managed".
2. The site key goes into `account-config.js` (public). The secret key goes only into Supabase (step A9).

**E. Email (SMTP)**

For production email, configure a transactional provider and a verified sending domain. Set SPF, DKIM and DMARC, then enter the SMTP settings under Authentication → Emails. The GitHub Pages hostname cannot serve as the sending domain.

**F. Email templates**

Confirm signup: link `{{ .SiteURL }}?token_hash={{ .TokenHash }}&type=signup`. Reset password: `{{ .SiteURL }}?token_hash={{ .TokenHash }}&type=recovery`. Change email: `{{ .SiteURL }}?token_hash={{ .TokenHash }}&type=email_change`. Reauthentication: the six-digit `{{ .Token }}`. Plain wording, the site name, and "If you did not ask for this, ignore this email." Turn off the magic-link template (magic links are not used). I will provide the exact HTML at stage 2.

**G. GitHub repository**

Nothing new: no secrets are needed in GitHub Actions. Optional and recommended: turn on secret scanning and push protection in the repository's security settings.

## 10. Implementation order (stage 2)

1. SQL migration and SQL tests; static RLS check.
2. Vendored client, `account-config.js`, `account.html` with sign-up, sign-in, OAuth, confirmation, reset, sign out; CSP; Turnstile.
3. Account settings: opt-in, two-factor, linked identities, export, delete.
4. Header menu on every page.
5. Studio, then Coatings, then Atlas, then Notes: save, open, conflicts; import of local work.
6. Privacy page; README, `website/README.md`, SECURITY.md and journal.
7. Checks: `check-site.py` (CSP per page, header link, privacy page), `check-private-data.py` (new secret patterns), `check-accounts.mjs` (redirect validation, import mapping, serialisation round trips, vendored file hash) and a browser check of the account page against a local mock of the Auth and REST endpoints, run by `run_browser_checks.py`.

Repository and browser tests used a local mock. Provider sign-in, confirmation email delivery and Turnstile each require a separate live test after configuration.

## 11. Risks that remain

1. **Tokens readable by script.** A static site cannot use HttpOnly cookies, so the session lives in `sessionStorage` or `localStorage`, where a successful XSS could read it. Mitigated by the strict CSP (scripts only from the site and, on one page, Cloudflare), no `innerHTML` with outside data, short JWT lifetime and refresh-token reuse detection. Not removed.
2. **Clickjacking.** `frame-ancestors` and `X-Frame-Options` do not work from a `<meta>` tag, and GitHub Pages cannot send headers. The account page hides its forms when framed, which helps but a determined attacker with scripts disabled in a sandboxed frame could still show the page. Removing this fully needs headers, for example by putting the site behind Cloudflare or another host that can send them.
3. **Supply chain.** The vendored Supabase client and the Turnstile script run with full access to the account page. The vendored file is pinned and hash-checked; the Turnstile script cannot be pinned (Cloudflare serves it live).
4. **Leaked-password check needs a paid plan.** On the free plan, only the length rule applies.
5. **No TOTP recovery codes.** Losing the authenticator means contacting the administrator, who must verify identity by email; this is a manual, social-engineering-prone step.
6. **Account linking by email.** Automatic linking trusts that Google and GitHub verified the email. If a provider ever returned an unverified address as verified, an attacker could join someone's account. Supabase only links verified emails, but this rests on the providers.
7. **Email delivery and spoofing.** Without a domain with SPF, DKIM and DMARC, confirmation mails may land in spam, and lookalike phishing mails are easier.
8. **Third parties see visitors of the account page.** Cloudflare (Turnstile) and, if chosen, Google or GitHub. Disclosed in the privacy notice.
9. **Abuse of storage.** 500 items of up to 1 MB each per account, and CAPTCHA on sign-up, limit but do not stop someone creating many accounts to use space. The owner can watch database size in the dashboard; Supabase stops writes when the free plan's database limit is reached.
10. **Data in transit to the US.** Supabase, Cloudflare, Google and GitHub are US companies; the EU region covers data at rest in the database, not every subprocessor.
11. **Owner account security.** Whoever holds the project’s Supabase, Google Cloud, GitHub or Cloudflare logins controls the accounts. Two-factor on all four is strongly recommended.
12. **Things only a live test can confirm**: the `amr` timestamps used by account deletion, the exact CSP needed by Turnstile, and the dashboard names, which Supabase renames from time to time.

## 12. As built (stage 2)

Files: `website/account.html`, `account.js`, `account.css` (the page); `account-config.js` (public settings), `account-core.js` (shared rules), `account-menu.js` and `account-ui.css` (header, on every page with the site header); `account-client.js` (loads the pinned client, keeps the session) and `account-work.js` ("Save to account", "From account") on Studio, Coatings, Atlas and Notes; `privacy.html`; `vendor/supabase.js` (supabase-js 2.119.2, MIT); `supabase/migrations/20261215000000_accounts.sql`; `supabase/tests/accounts.sql` and `auth-stub.sql`; `website/scripts/set_accounts_project.py`, `accounts_mock_server.py`, `check-accounts.cjs`, `check_accounts_sql.py`, `check-accounts-ui.mjs`.

Differences from the draft above:

1. The referrer policy is `strict-origin`. Cross-origin HTTPS requests can carry the origin without the path or query string.
2. The opt-in and two-factor rules in the SQL call two small security-definer functions (`account_mfa_ok`, `account_saving_on`) instead of reading `auth.mfa_factors` inside the policy, so the policies do not depend on the `authenticated` role being allowed to read that table. The opt-in also applies to updates, not only inserts.
3. `delete_my_account` also refuses an aal1 session of a person with two-factor on.
4. Notes keep images as Blobs; in the account (and in the import from the account page) they travel as `data:` URLs, the same form as Notes' own "Save a copy". A note over 1 MB (usually because of images) is refused with a message instead of being cut.
5. On the account page the Notes database is read without creating it, because creating an empty `elyvris-notes` database would break Notes.
6. On screens up to 420 px the header packs a little tighter so the account button fits.
7. Signed-out visitors see only the header link; tools show no account buttons until someone is signed in in that browser, and the vendored client is not downloaded.
8. Linking another provider (Add Google, Add GitHub) needs "Manual linking" turned on in Supabase, Authentication, Sign In / Providers. Add this to step A5 of the checklist.

After section 9: run `python website/scripts/set_accounts_project.py --url https://<ref>.supabase.co --key sb_publishable_... --turnstile 0x4...`; it writes `account-config.js` and adds the project to the pages' `connect-src`, refusing anything that looks like a secret.


## 13. Company workspaces

The initial implementation (16 December 2026) included self-service creation, roles, invitations and shared files.

### 13.1 What it is

A business account is a company inside Elyvris. Each person keeps their own sign-in and their personal saved work; a person can also belong to one or more companies. In the tools, "Save to account" asks where to save, "My work" or the company's name, and "From account" lists both. Nothing about personal accounts changes, and nothing changes for visitors without an account.

### 13.2 Roles

| Role | Read company work | Save and change company work | Delete company work | Invite and remove members, change roles | Edit company profile | Delete the company |
| --- | --- | --- | --- | --- | --- | --- |
| Owner | yes | yes | yes | yes | yes | yes |
| Admin | yes | yes | yes | yes, except owners | yes | no |
| Member | yes | yes | only what they saved | no | no | no |
| Viewer | yes | no | no | no | no | no |

A company always has at least one owner. The last owner cannot leave, be removed or delete their own personal account until they hand over ownership or delete the company. This is enforced in the database, not only in the page.

### 13.3 Data model (additions to the SQL in section 4)

```sql
create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 120),
  country    text check (country ~ '^[A-Z]{2}$'),                      -- ISO 3166 code, optional
  vat_number text check (vat_number ~ '^[A-Z]{2}[A-Z0-9]{2,13}$'),     -- format only; not checked with VIES
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.organization_members (
  org_id     uuid not null references public.organizations (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  email      text not null,                                            -- copied at join, so colleagues can see who is in
  joined_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);
create table public.organization_invites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations (id) on delete cascade,
  email       text not null check (char_length(email) <= 254),
  role        text not null check (role in ('admin', 'member', 'viewer')),
  token_hash  text not null unique,                                    -- sha256 of the secret in the link; the secret is never stored
  invited_by  uuid not null references auth.users (id) on delete cascade,
  expires_at  timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz
);
alter table public.saved_work add column org_id uuid references public.organizations (id) on delete cascade;
alter table public.saved_work add column saved_by uuid references auth.users (id) on delete set null;
```

`saved_work.org_id` empty means personal work, as today. For company work, `user_id` stays the person who saved it (and `saved_by` keeps that when their account is deleted, so the company keeps its work).

Row Level Security, through small security-definer helpers `org_role(org_id)` (the caller's role in that company or null) and the existing two-factor check:

- `organizations`: members read their companies; admins and owners update; anyone signed in may create one (a trigger makes the creator its owner in the same transaction); only owners delete. At most 10 companies created per person.
- `organization_members`: members see the member list of their companies (emails and roles, nothing else); admins and owners add, change and remove members (not owners, unless they are owners); a member may remove themselves; the last-owner rule above is a trigger.
- `organization_invites`: admins and owners create, list and withdraw; nobody reads `token_hash` back. Accepting goes through `accept_invite(token)`, a security-definer function that hashes the token, checks it is unexpired and unused, and checks that the signed-in person's confirmed email equals the invited email (case-insensitive). An invite link sent to the wrong person is useless.
- `saved_work`: the existing own-row policies stay for personal work. For company work: read with any role; insert and update with member, admin or owner; delete with admin or owner, or by the member who saved it. Opt-in: saving company work needs the saver's own opt-in, as for personal work. Two-factor stays per person; a company can also require it for all members (`organizations.require_mfa`), checked in the same restrictive policy.
- Limits: 2000 items per company, 50 members, 100 open invites.

SQL tests in the style of `supabase/tests/accounts.sql`: a non-member reads nothing of a company; a viewer cannot write; a member cannot delete another member's item or change roles; an admin cannot remove an owner; the last owner cannot leave; an invite works once, expires, and fails for a different email; removing a member removes their access at once.

### 13.4 Inviting colleagues

The admin types the colleague's email and role. The page shows a one-time link, `account.html#invite=<secret>`, to copy and send by any channel (email, chat). The secret is in the fragment, so it is never sent to GitHub Pages or appears in server logs.

Sending the invitation email from Elyvris would need a Supabase Edge Function holding SMTP credentials, plus abuse protection, so that anyone creating a free company cannot use Elyvris to send mail to arbitrary addresses. I recommend the copy-a-link approach first and adding sent emails later if the owner wants them.

### 13.5 Pages

- Account page: a "Companies" section: create a company; for each company, the profile (name, country, VAT number), members with roles, invites, "Leave", and for owners "Delete the company".
- Tools: the save dialog gets a "Save to" choice (My work or each company where the person may write); "From account" groups items by My work and each company.
- Export: "Download my data" also includes the companies the person belongs to and the company work they saved. An owner can download all of a company's work.
- Privacy notice: company members see each other's email and role; the company profile is visible to its members; a company's work stays when a member leaves.

### 13.6 Risks and open points

1. Self-serve companies make "invite by link" the main abuse path: a leaked link lets the wrong person in only if their confirmed email matches, which mitigates it.
2. The VAT number is checked for format only. Checking it against the EU VIES service would need a server-side call; not planned.
3. Members' emails become visible to colleagues; this is expected but goes in the privacy notice.
4. Roles are enforced by the database, but the first version has no audit log of who changed what.
5. The initial release did not include billing.

### 13.7 Deployment dependencies

Company and personal accounts share the same Supabase project and provider configuration. Section 9 covers the original setup.

## 14. Live project and go-live (2026-12-16)

### Infrastructure

- Supabase project `elyvris-accounts`, ref `oiufprvpeutcknlrcjpe`, organisation "Elyvris" (free plan), region Frankfurt (`eu-central-1`). The Grid project is unchanged.
- Migrations applied, in order: `20261215000000_accounts`, `20261216000000_business_accounts`, `20261216000100_revoke_trigger_execute`, `20261216000200_exact_grants`.
- Both SQL test suites (`supabase/tests/accounts.sql`, `business.sql`) ran on the live database inside a rolled-back transaction and passed; nothing was left behind.
- The live run found a real problem the local run had missed: Supabase grants `anon` and `authenticated` all privileges on every new table, and the first migrations revoked them from `anon` only. `authenticated` could therefore read invitation hashes (only for companies where it is an admin, because Row Level Security still applied) and held `TRUNCATE`, which the API cannot send. `20261216000200_exact_grants` grants exactly what the design needs; the local test database now copies Supabase's default grants, and a test pins every role's privileges, so this cannot come back unnoticed. No real account existed at the time.
- Supabase security advisor: one finding fixed (trigger functions callable through the API, `20261216000100`). Eight warnings remain by design: signed-in users may call `create_organization`, `create_invite`, `accept_invite` and `delete_my_account` (the page's own actions), and `org_role`, `org_mfa_ok`, `account_mfa_ok` and `account_saving_on`, which the policies need and which only tell the caller about themselves.
- Cloudflare Turnstile widget "Elyvris accounts", hostname `diogo-poeta.github.io`, Managed mode. Its site key is in `website/account-config.js`; the secret key is excluded from the site.
- `website/account-config.js` holds the project URL, the publishable key and the Turnstile site key (all public), set with `set_accounts_project.py`.

### Original dashboard checklist (see the release candidate above for current provider availability)

The following dashboard tasks were tracked separately from the code deployment.

1. Supabase, Authentication, URL Configuration: Site URL `https://diogo-poeta.github.io/elyvris/account.html`; Redirect URLs exactly that address.
2. Supabase, Authentication, Attack Protection: turn on CAPTCHA, provider Cloudflare Turnstile, and paste the secret key of the "Elyvris accounts" widget (Cloudflare dashboard, Turnstile, the widget, Settings). Without this the page shows the widget but the server does not check it.
3. Supabase, Authentication, Sign In / Providers: Email on with "Confirm email"; minimum password length 12; "Manual linking" on; anonymous, phone and magic-link sign-in off. The leaked-password check needs the Pro plan; the project is on the free plan, so it stays off (risk 4 in section 11).
4. Supabase, Authentication, Emails: an SMTP provider and a sending domain controlled by the project (Supabase's built-in email reaches only the project's team members), and the templates in section 9 F.
5. Google Cloud: OAuth client with redirect URI `https://oiufprvpeutcknlrcjpe.supabase.co/auth/v1/callback`; paste its ID and secret into Supabase, Providers, Google. GitHub: OAuth app with the same callback; paste into Supabase, Providers, GitHub.
6. Supabase, JWT expiry 900 s (section 9 A7).
7. Then, on the live site: create an account with email, confirm it, sign in with Google and with GitHub, turn on two-factor, create a company, invite a second address, accept, save a design to the company, export, delete. Until these pass, report the live sign-in as untested.

## 15. Following coatings together (version 0.1.1)

The Team page (`website/team.html`) shows the coatings a company shares: who started and last saved each one, its versions with what changed, and notes. Migration `20261224000000_company_team.sql`; tests `supabase/tests/team.sql`, `website/scripts/check-team-ui.mjs`, `website/scripts/check-coating-compare.cjs`.

**What it is not.** It shows work that a person chose to save to the company. There is no online status, no time spent, no count per person and no record of who looked at what. The "new" marks are kept in the reader's browser. Keep it this way.

**Tables.** `saved_work.updated_by`, `saved_work_versions` (written only by a trigger, company coatings only, the newest 30, nothing over 128 kB), `work_notes` (added and deleted, never edited; author and company come from the database) and `organization_keys` (added by owners and admins, never changed or deleted). All follow the company role and two-factor policies of section 13.

**Company key.** A random 256-bit key encrypts the content of company work, versions and notes with AES-256-GCM. Each box is bound to its company and tool, or to its design for a note. The key is stored encrypted with a key derived from the company passphrase (PBKDF2-SHA-256, 600,000 iterations). A new passphrase creates a new key and carries the older ones inside it, so earlier work stays readable. If the old passphrase is lost, a manager can start again; what was saved before can then no longer be opened.

**Kept in the browser.** After the passphrase is typed once, the key stays in IndexedDB as a non-extractable `CryptoKey`, for 12 hours, or 30 days with "Keep me signed in". Signing out deletes it. This is a trade: typing the passphrase at every save was safer against someone using an unlocked browser, and nobody would have used it. Script running on our own pages could use the key while it is there, which is why the script policy of these pages allows only our own files.

**Limits to know.**
- The service sees file labels, email addresses, roles, sizes and times, and which design has notes.
- A removed member keeps what they copied, and the passphrase they knew. Managers should set a new one.
- A viewer sees everything the company shares. For a customer who should follow one project, share a project instead (section 16).
- Changes appear within a minute, or on returning to the page. It is not live editing.

**Order of release.** Apply the migration first, then publish the site. The current site keeps working with the new tables; the new site does not work without them.

**Microsoft sign-in.** The button appears by itself once the Azure provider is on in Supabase.
1. Microsoft Entra admin centre, App registrations, New registration. Name "Elyvris". Accounts in any organisational directory and personal Microsoft accounts. Redirect URI, platform Web: `https://oiufprvpeutcknlrcjpe.supabase.co/auth/v1/callback`.
2. Manifest: add the optional claims `xms_edov` and `email` to `idToken` and `xms_edov` to `accessToken`, as in the [Supabase guide](https://supabase.com/docs/guides/auth/social-login/auth-azure). They tell Supabase whether the email address is verified. Do not skip this: accounts are matched by email.
3. Certificates and secrets, New client secret. Put its expiry date in the calendar; sign-in with Microsoft stops when it expires.
4. Supabase, Authentication, Sign In / Providers, Azure: paste the client ID and the secret, leave the tenant URL empty.

## 16. Shared projects (version 0.1.2)

A company copies chosen coatings into a project and invites people of other companies. Migration `20261225000000_shared_projects.sql`; tests `supabase/tests/projects.sql` and `website/scripts/check-projects-ui.mjs`; dialogs `website/team-share.js`.

**A project is a row of `organizations` with a `host_id`.** It has its own work, versions, notes, invitations and key, so every policy of sections 13 and 15 applies to it unchanged. A project never contains a project, and its host never changes.

**Who gets in.** `org_role` looks at the caller's role in the host first, then at a direct membership of the project. People of the host therefore keep their company role in its projects, and lose the projects when they leave. The rows of `organization_members` with a project's id are its guests, and only they. A guest has one of two roles: `commenter` (reads, writes notes) or `member` (also saves designs). Only owners and admins of the host create a project, invite, remove, set the passphrase or delete it. If the host requires two-factor, its guests need it too.

**What a guest can read.** The project, its coatings with the versions saved in it, its notes, the name of the host, the other guests, and the email address of the people of the host who worked in the project (`project_people`). Not the other work, projects, members, invitations or key of the host.

**Copies, not links.** Sharing encrypts the current design again with the project key and saves it as version 1. Earlier versions, reasons and notes stay in the company. A later change to the original does not reach the project by itself.

**Keys.** A project has its own random key, wrapped with its own passphrase, exactly like a company key. `organization_keys.host_box` holds the same keys sealed with the host's company key, so people of the host open the project without a second passphrase, and an admin can set a new project passphrase without the old one. Guests can read this box and cannot open it. If the company loses its passphrase and starts again, its people need the project passphrase.

**Account deletion.** A guest is often the only person listed in a project. `delete_my_account` deletes only companies where the person is alone, never projects, and hands work saved in a project to an owner of the host.

**Limits to know.**
- Removing a guest stops access at once. Copies they made stay with them, and they still know the passphrase: set a new one if the project goes on.
- The company of a guest is text written by the person who invites. Elyvris does not verify it, and the page says so.
- Projects hold coatings only, at most 200; a company has at most 50 projects; a project has at most 50 guests.
- Everyone in the host company sees all its projects, viewers too.

**Order of release.** Migration first, then the site. The migration was applied to the live project on 2026-12-25 (its functions match this file), and the private account report counts companies only (`host_id is null`).
