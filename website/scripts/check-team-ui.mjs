// The Team page with three colleagues in three separate browsers, against the local mock of the accounts project.
//   node website/scripts/check-team-ui.mjs [folder for pictures]     (needs Node Playwright and Chromium)
// Checks: the company passphrase is typed once per person; a shared coating shows its author, versions, what changed and
// the result; notes; comparing and bringing back a version; a viewer follows but cannot write; an outsider sees nothing;
// a new passphrase still opens earlier work; sign-out forgets the key; nothing readable reaches the service; phone width.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { console.log(JSON.stringify({ status: 'skipped', reason: 'Node Playwright not installed' })); process.exit(0); }
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.resolve(here, '..'), pics = process.argv[2];
const PORT = 8900 + Math.floor(Math.random() * 90), BASE = `http://127.0.0.1:${PORT}`, MOCK = 'http://127.0.0.1:8775';
const py = process.platform === 'win32' ? 'python' : 'python3';
const kids = [spawn(py, ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: site, stdio: 'ignore' }), spawn(py, [path.join(here, 'accounts_mock_server.py')], { stdio: 'ignore' })];
process.on('exit', () => kids.forEach(k => k.kill()));
const results = [], check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(ok ? '  ok:' : 'FAIL:', name, ok ? '' : detail); };
const get = url => new Promise((resolve, reject) => { http.get(url, { agent: false }, res => { let b = ''; res.setEncoding('utf8'); res.on('data', c => { b += c; }); res.on('end', () => resolve(b)); }).on('error', reject); });
const mock = async p => JSON.parse(await get(MOCK + '/mock/' + p));
for (const url of [BASE + '/team.html', MOCK + '/mock/log']) for (let i = 0; ; i++) { try { await get(url); break; } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)); } }

const errors = [], sent = [], shot = async (page, name) => { if (pics) await page.screenshot({ path: path.join(pics, name + '.png') }); };
let browser;
async function person(email, link) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }), page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(email + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(email + ': ' + m.text()); });
  page.on('request', r => { if (r.url().startsWith(MOCK) && r.postData()) sent.push(r.postData()); });
  await page.goto(link || BASE + '/account.html'); await page.waitForSelector('#v-signin:not([hidden])');
  await page.click('#tab-up'); await page.fill('#in-email', email); await page.fill('#in-password', 'violet beam through thin films');
  await page.check('#in-consent'); await page.click('#b-email'); await page.waitForSelector('#v-sent:not([hidden])');
  const letter = await mock('mail?email=' + encodeURIComponent(email));
  await page.goto(`${BASE}/account.html?token_hash=${letter.token_hash}&type=signup`); await page.waitForSelector('#v-home:not([hidden])');
  if (link) { await page.click('#b-join'); await page.waitForSelector('.acct-org h3'); }
  await page.check('#in-saving'); await page.waitForTimeout(250);
  return page;
}
async function invite(page, email, role) {
  await page.goto(BASE + '/account.html'); await page.waitForSelector('.acct-org input[type=email]');
  await page.fill('.acct-org input[type=email]', email); await page.selectOption('.acct-org form:has(input[type=email]) select', role);
  await page.click('.acct-org button:has-text("Make an invitation link")');
  return page.locator('.acct-invite-link input').inputValue();
}
const phrase = async (page, value) => { const d = page.locator('.acct-company-key'); await d.locator('input').first().fill(value); await d.locator('button[type=submit]').click(); };
const team = async (page, hash = '') => { await page.goto('about:blank'); await page.goto(BASE + '/team.html' + hash); };
const ready = page => page.waitForSelector('#versions li .t-by');
async function save(page, label, change, dialog) {
  await page.click('#account-work button:has-text("Save to account")'); await page.waitForSelector('.acct-dialog input');
  if (dialog) await dialog(page);
  if (label) await page.fill('.acct-dialog input', label);
  if (change) await page.fill('.acct-dialog label:has-text("What did you change") input', change);
}
const SECRET = 'opal river company passphrase', NEXT = 'granite meadow company passphrase';
const design = l => '#d=' + encodeURIComponent(JSON.stringify({ g: 'ar', f: 420, t: 680, a: 0, p: 'avg', s: 'NBK7', m: ['MgF2', 'Ta2O5'], c: 4, l }));
const FIRST = [['MgF2', 97], ['Ta2O5', 124], ['MgF2', 31], ['Ta2O5', 16]], BETTER = [['MgF2', 94.6], ['Ta2O5', 127.8], ['MgF2', 33.1], ['Ta2O5', 14.3]];

try {
  await mock('reset'); browser = await chromium.launch();
  const guest = await (await browser.newContext()).newPage(); await guest.goto(BASE + '/team.html#item=00000000-0000-4000-8000-000000000001');
  await guest.waitForSelector('#gate:not([hidden])');
  check('a guest is asked to sign in, and the link comes back afterwards', /return=item/.test(await guest.getAttribute('#gate-actions a', 'href')));
  await shot(guest, '1-guest');

  const ana = await person('ana@films.invalid');
  await team(ana); await ana.waitForSelector('#gate:not([hidden])');
  check('someone without a company is told how to start', /Start with your company/.test(await ana.textContent('#gate')));
  await ana.goto(BASE + '/account.html'); await ana.waitForSelector('#v-home:not([hidden])');
  await ana.click('#org-new summary'); await ana.fill('#org-name', 'Fern Optics'); await ana.click('#f-org-new button[type=submit]'); await ana.waitForSelector('.acct-org h3');
  const toBen = await invite(ana, 'ben@films.invalid', 'member'), toCleo = await invite(ana, 'cleo@films.invalid', 'viewer');
  const ben = await person('ben@films.invalid', toBen), cleo = await person('cleo@films.invalid', toCleo), dan = await person('dan@elsewhere.invalid');

  await team(ben); await ben.waitForSelector('#gate:not([hidden])');
  check('a member waits for an owner to choose the passphrase', /Almost ready/.test(await ben.textContent('#gate')) && await ben.locator('#gate-actions > *').count() === 0);
  await team(ana); await ana.click('#gate-actions button'); await ana.waitForSelector('.acct-company-key'); await shot(ana, '2-choose-passphrase');
  const suggested = await ana.locator('.acct-company-key input').first().inputValue();
  check('a passphrase is suggested', /^[a-z]{6}(-[a-z]{6}){3}$/.test(suggested), suggested);
  await phrase(ana, SECRET);
  check('it must be stored first', /Store it first/.test(await ana.textContent('.acct-company-key [role=alert]')));
  await ana.check('.acct-company-key input[type=checkbox]'); await ana.click('.acct-company-key button[type=submit]');
  await ana.waitForFunction(() => /Nothing shared in Fern Optics yet/.test(document.querySelector('#gate').textContent));

  // Ana shares a first design. The browser has the key already: no second question.
  await ana.goto('about:blank'); await ana.goto(BASE + '/coating.html' + design(FIRST)); await ana.waitForSelector('#account-work button');
  await save(ana, 'Camera lens AR', '', p => p.selectOption('.acct-dialog select', { label: 'Fern Optics (shared with its members)' }));
  await shot(ana, '3-save'); await ana.click('.acct-dialog button:has-text("Save")');
  await ana.waitForFunction(() => /Your colleagues see it on the Team page/.test(document.body.innerText));
  check('saving asks for no passphrase again', true);
  check('the designer links to the Team page', await ana.locator('#account-work a:has-text("Team")').count() === 1);

  // Ben types the passphrase once (a wrong one is refused in place), sees it and improves it.
  await team(ben); await ben.click('#gate-actions button'); await phrase(ben, 'not the right passphrase');
  await ben.waitForFunction(() => /not the company passphrase/.test(document.querySelector('.acct-company-key')?.textContent || ''));
  await phrase(ben, SECRET); await ready(ben);
  check('Ben sees the design, its author and its result', /Camera lens AR/.test(await ben.textContent('#items')) && /ana/.test(await ben.textContent('#items')) && /Mean R/i.test(await ben.textContent('#figures')) && /Last saved by ana/.test(await ben.textContent('#item-line')));
  await ben.fill('#note', 'Can we trade a little width for a lower peak at 680 nm?'); await ben.click('#note-form button');
  await ben.waitForFunction(() => /trade a little width/.test(document.querySelector('#notes').textContent));
  await ben.click('#open'); await ben.waitForFunction(() => /Opened “Camera lens AR”/.test(document.body.innerText));
  await ben.evaluate(h => { location.hash = h; }, design(BETTER)); await ben.waitForTimeout(600);
  await save(ben, '', 'Thicker second layer, flatter in the red'); await ben.click('.acct-dialog button:has-text("Save changes")');
  await ben.waitForFunction(() => /Saved “Camera lens AR” to Fern Optics/.test(document.body.innerText));

  // Ana comes back.
  await team(ana); await ready(ana);
  const versions = await ana.textContent('#versions');
  check('Ana sees who changed it, why, and what it did', /ben saved version 2, the latest/.test(versions) && /flatter in the red/.test(versions) && /Layer 2, Ta₂O₅: 124\.0 → 127\.8 nm/.test(versions) && /Mean R: 0\.215 % → 0\.098 %\s*Highest R: 0\.530 % → 0\.706 %/.test(versions), versions);
  check('it is marked as new for her', await ana.locator('#items .t-new').count() === 1);
  await ana.click('#items .t-pick'); await ready(ana);
  check('and not after she opened it', await ana.locator('#items .t-new').count() === 0);
  await ana.click('#versions button:has-text("Compare")');
  check('the chart compares with version 1', await ana.textContent('#lg-then') === 'Version 1');
  await ana.evaluate(() => { document.querySelector('#item').scrollTop = 0; }); await ana.waitForTimeout(400); await shot(ana, '4-team');
  await ana.fill('#note', 'Yes, this one is ready for a test run.\nPlease keep the other version too.');
  await ana.click('#note-form button'); await ana.waitForFunction(() => /test run/.test(document.querySelector('#notes').textContent));
  await ana.click('#link'); const link = await ana.evaluate(() => navigator.clipboard.readText()); check('copied link', /team\.html#item=/.test(link), link);
  const [file] = await Promise.all([ana.waitForEvent('download'), ana.click('#table')]);
  check('layer table', /2,Ta₂O₅,127\.8,2\.\d+,0/.test(fs.readFileSync(await file.path(), 'utf8')));
  const [report] = [await ana.getAttribute('#report', 'href')]; check('the report opens this design', report.startsWith('coating-report.html#d='));

  // A draft note survives the automatic refresh while a colleague writes.
  await team(ben); await ready(ben); await ben.fill('#note', 'half a thou'); await ana.fill('#note', 'One more thing'); await ana.click('#note-form button'); await ana.waitForFunction(() => /One more thing/.test(document.querySelector('#notes').textContent));
  await ben.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await ben.waitForFunction(() => /One more thing/.test(document.querySelector('#notes').textContent));
  check('a colleague’s note appears by itself and the draft stays', await ben.inputValue('#note') === 'half a thou');
  ben.on('dialog', d => d.accept()); ana.on('dialog', d => d.accept());
  await ben.click('#versions button:has-text("Bring back")'); await ben.waitForFunction(() => /saved version 3, the latest/.test(document.querySelector('#versions').textContent));
  check('an earlier version can be brought back, and nothing is lost', /Back to version 1/.test(await ben.textContent('#versions')) && await ben.locator('#versions li').count() === 3);
  check('Ben cannot delete Ana’s notes', await ben.locator('#notes button:has-text("Delete")').count() === 1);

  // Cleo is a viewer.
  await team(cleo, new URL(link).hash); await cleo.click('#gate-actions button'); await phrase(cleo, SECRET); await ready(cleo);
  check('a viewer follows everything and writes nothing', !await cleo.isVisible('#note-form') && await cleo.locator('#versions button:has-text("Bring back")').count() === 0 && await cleo.locator('#notes button').count() === 0 && /test run/.test(await cleo.textContent('#notes')));

  // Ana sets a new passphrase. Ben is asked again; earlier work still opens.
  await team(ana); await ready(ana); await ana.click('.about summary'); await ana.click('#new-key');
  const d = ana.locator('.acct-company-key'); await d.locator('input[type=password]').fill('a wrong old passphrase'); await d.locator('input[type=text]').fill(NEXT); await d.locator('input[type=checkbox]').last().check(); await d.locator('button[type=submit]').click();
  await ana.waitForFunction(() => /current passphrase is not right/.test(document.querySelector('.acct-company-key').textContent)); await shot(ana, '5-new-passphrase');
  await d.locator('input[type=password]').fill(SECRET); await d.locator('button[type=submit]').click(); await ana.waitForFunction(() => /new company passphrase is set/.test(document.body.innerText)); await ready(ana);
  await team(ben); await ben.click('#gate-actions button'); await phrase(ben, SECRET);
  await ben.waitForFunction(() => /not the company passphrase/.test(document.querySelector('.acct-company-key')?.textContent || '')); await phrase(ben, NEXT); await ready(ben);
  check('the new passphrase opens the work saved before it', await ben.locator('#versions li').count() === 3 && /flatter in the red/.test(await ben.textContent('#versions')) && /trade a little/.test(await ben.textContent('#notes')));

  // Nothing readable is stored or sent; the kept key cannot be read out; signing out forgets it.
  const stored = JSON.stringify([await mock('rows'), await mock('team'), sent]);
  check('no design, note, reason or passphrase is readable by the service', !/Ta2O5|127\.8|trade a little|flatter in the red|test run|Back to version|opal river|granite meadow/.test(stored));
  const keys = page => page.evaluate(() => new Promise(done => { const o = indexedDB.open('elyvris-company-keys', 1); o.onupgradeneeded = () => o.result.createObjectStore('keys'); o.onsuccess = () => { const q = o.result.transaction('keys').objectStore('keys').getAll(); q.onsuccess = () => { o.result.close(); done(q.result.map(x => x.key.extractable)); }; }; }));
  check('the kept keys cannot be exported', (k => k.length === 2 && k.every(x => x === false))(await keys(ben)));
  await team(dan, new URL(link).hash); await dan.waitForSelector('#gate:not([hidden])');
  check('an outsider with the link sees nothing', /Start with your company/.test(await dan.textContent('#gate')) && !/Camera lens/.test(await dan.content()));

  await ben.setViewportSize({ width: 375, height: 812 }); await ben.waitForTimeout(400);
  check('phone width: nothing wider than the screen', await ben.evaluate(() => document.documentElement.scrollWidth <= innerWidth), await ben.evaluate(() => document.documentElement.scrollWidth));
  if (pics) await ben.screenshot({ path: path.join(pics, '6-phone.png'), fullPage: true });
  const tab = await ben.context().newPage(); await tab.goto(BASE + '/team.html'); const other = await tab.evaluate(() => document.querySelector('#gate-title').textContent + document.querySelector('#items').textContent);
  check('another tab needs its own sign-in unless “Keep me signed in” is on', !/Camera lens/.test(other)); await tab.close();
  await ben.goto(BASE + '/account.html#signout'); await ben.waitForSelector('#v-signout:not([hidden])'); await ben.locator('#v-signout button').first().click(); await ben.waitForSelector('#v-signin:not([hidden])');
  check('signing out forgets the company key', (await keys(ben)).length === 0);
  await ben.goBack(); await ben.goBack().catch(() => {}); await ben.waitForTimeout(500);
  check('the Back button shows no work after signing out', !/Camera lens|trade a little/.test(await ben.evaluate(() => document.body.innerText)));
  check('no page errors', !errors.length, errors.join(' | '));
} catch (e) { check('ran to the end', false, e.stack + '\n' + errors.join('\n')); }
finally { if (browser) await browser.close(); }
const bad = results.filter(r => !r.ok).length;
console.log(JSON.stringify({ status: bad ? 'failed' : 'passed', check: 'Team page', tests: results.length, failed: bad }));
process.exit(bad ? 1 : 0);
