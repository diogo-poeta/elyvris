# Security

Please do not open a public issue for a security problem.

Report it privately: **Security** tab → **Report a vulnerability**. Include what is affected, the steps to see it, and the impact.

A first reply comes within 7 days. Please keep the problem private until it is fixed.

Covered: the website and its source on `main`, including Elyvris accounts (sign-in, saved work, the SQL in `supabase/`).

Not a security problem: the publishable Supabase keys in `website/grid-config.js` and `website/account-config.js`, and the Turnstile site key there (public by design).

Do not access other people's data, run load or denial-of-service tests, or scan the site or its database.
