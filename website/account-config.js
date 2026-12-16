'use strict';
// Public settings of the Elyvris accounts project (Supabase, EU region; not the Grid project).
// Only public values belong here: the project URL, the publishable key (sb_publishable_...) and the
// Cloudflare Turnstile site key. NEVER the secret key, the service_role key or the Turnstile secret.
// Set them with: python website/scripts/set_accounts_project.py (it also updates the pages' security policy).
// On localhost the pages use the local mock (scripts/accounts_mock_server.py); add ?accounts=live for the real project.
(() => {
  const PROJECT = { url: 'https://oiufprvpeutcknlrcjpe.supabase.co', key: 'sb_publishable_wqXN6fk0iMaoPARTmf286A_9BmJzmGN', turnstile: '0x4AAAAAAGyau2ZXlPSTtANh' };
  const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  const mock = local && new URLSearchParams(location.search).get('accounts') !== 'live';
  window.ACCOUNT_CONFIG = Object.freeze({
    url: mock ? 'http://127.0.0.1:8775' : PROJECT.url,
    key: mock ? 'mock-publishable-key' : PROJECT.key,
    turnstile: mock ? '' : PROJECT.turnstile,
    enabled: mock || !!(PROJECT.url && PROJECT.key),
    // Enable email only after testing custom SMTP, confirmation, recovery and server-side CAPTCHA.
    mock, emailReady: mock, linkingReady: mock,
    storageKey: 'elyvris-account'
  });
})();
