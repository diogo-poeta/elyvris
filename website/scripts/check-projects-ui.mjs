// Shared projects on the Team page: a host company, a guest who can edit, a guest who can comment and a colleague, in
// four separate browsers, against the local mock of the accounts project.
//   node website/scripts/check-projects-ui.mjs [folder for pictures]     (needs Node Playwright and Chromium)
// Checks: only the chosen coating is copied, without its earlier versions, notes or reasons; the guests see nothing else;
// who can read is written on the page; roles; the colleague needs no second passphrase; a new passphrase; removal; phone width.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import http from 'node:http';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { console.log(JSON.stringify({ status: 'skipped', reason: 'Node Playwright not installed' })); process.exit(0); }
const here = path.dirname(fileURLToPath(import.meta.url)), site = path.resolve(here, '..'), pics = process.argv[2];
const PORT = 8800 + Math.floor(Math.random() * 90), BASE = `http://127.0.0.1:${PORT}`, MOCK = 'http://127.0.0.1:8775';
const py = process.platform === 'win32' ? 'python' : 'python3';
const kids = [spawn(py, ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: site, stdio: 'ignore' }), spawn(py, [path.join(here, 'accounts_mock_server.py')], { stdio: 'ignore' })];
process.on('exit', () => kids.forEach(k => k.kill()));
const results = [], check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(ok ? '  ok:' : 'FAIL:', name, ok ? '' : detail); };
const get = url => new Promise((resolve, reject) => { http.get(url, { agent: false }, res => { let b = ''; res.setEncoding('utf8'); res.on('data', c => { b += c; }); res.on('end', () => resolve(b)); }).on('error', reject); });
const mock = async p => JSON.parse(await get(MOCK + '/mock/' + p));
for (const url of [BASE + '/team.html', MOCK + '/mock/log']) for (let i = 0; ; i++) { try { await get(url); break; } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)); } }

const errors = [], sent = [], shot = async (page, name) => { if (pics) await page.screenshot({ path: path.join(pics, name + '.png') }); };
let browser;
async function person(email, link, saving = true) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }), page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(email + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(email + ': ' + m.text()); });
  page.on('request', r => { if (r.url().startsWith(MOCK) && r.postData()) sent.push(r.postData()); });
  page.on('dialog', d => d.accept());
  await page.goto(link || BASE + '/account.html'); await page.waitForSelector('#v-signin:not([hidden])');
  await page.click('#tab-up'); await page.fill('#in-email', email); await page.fill('#in-password', 'violet beam through thin films');
  await page.check('#in-consent'); await page.click('#b-email'); await page.waitForSelector('#v-sent:not([hidden])');
  const letter = await mock('mail?email=' + encodeURIComponent(email));
  await page.goto(`${BASE}/account.html?token_hash=${letter.token_hash}&type=signup`); await page.waitForSelector('#v-home:not([hidden])');
  if (saving) { await page.check('#in-saving'); await page.waitForTimeout(250); }
  if (link) await page.click('#b-join');
  return page;
}
const phrase = async (page, value) => { const d = page.locator('.acct-company-key'); await d.locator('input').first().fill(value); if (await d.locator('input[type=checkbox]').count()) await d.locator('input[type=checkbox]').last().check(); await d.locator('button[type=submit]').click(); };
const team = async (page, hash = '') => { await page.goto('about:blank'); await page.goto(BASE + '/team.html' + hash); };
const ready = page => page.waitForSelector('#versions li .t-by');
const has = (page, sel, text) => page.waitForFunction(([s, t]) => (document.querySelector(s)?.textContent || '').includes(t), [sel, text]);
const text = page => page.evaluate(() => document.body.innerText);
const HOST = 'opal river company passphrase', PROJECT = 'quiet harbour project passphrase', NEXT = 'amber valley project passphrase';
const design = l => '#d=' + encodeURIComponent(JSON.stringify({ g: 'ar', f: 420, t: 680, a: 0, p: 'avg', s: 'NBK7', m: ['MgF2', 'Ta2O5'], c: 4, l }));
const FIRST = [['MgF2', 97], ['Ta2O5', 124], ['MgF2', 31], ['Ta2O5', 16]], BETTER = [['MgF2', 94.6], ['Ta2O5', 127.8], ['MgF2', 33.1], ['Ta2O5', 14.3]];
async function saveNew(page, label, l, place, reason) {
  await page.goto('about:blank'); await page.goto(BASE + '/coating.html' + design(l)); await page.click('#account-work button:has-text("Save to account")');
  await page.waitForSelector('.acct-dialog input'); await page.selectOption('.acct-dialog select', { label: place }); await page.fill('.acct-dialog input', label);
  if (reason) await page.fill('.acct-dialog label:has-text("What did you change") input', reason);
  await page.locator('.acct-dialog button', { hasText: /^Save( as new)?$/ }).click(); await has(page, 'body', 'Your colleagues see it');
}

try {
  await mock('reset'); browser = await chromium.launch();
  // The host: a company with two coatings; one has an internal version, reason and note.
  const ana = await person('ana@films.invalid');
  await ana.click('#org-new summary'); await ana.fill('#org-name', 'Fern Optics'); await ana.click('#f-org-new button[type=submit]'); await ana.waitForSelector('.acct-org h3');
  await ana.fill('.acct-org input[type=email]', 'ben@films.invalid'); await ana.click('.acct-org button:has-text("Make an invitation link")');
  const toBen = await ana.locator('.acct-invite-link input').inputValue();
  await team(ana); await ana.click('#gate-actions button'); await phrase(ana, HOST); await has(ana, '#gate', 'Nothing shared in Fern Optics yet');
  check('nothing to share yet, so the page only invites colleagues', !await ana.isVisible('#room'));
  await saveNew(ana, 'Secret mirror', BETTER, 'Fern Optics (shared with its members)');
  await saveNew(ana, 'Lens AR', FIRST, 'Fern Optics (shared with its members)', 'internal reason');
  await team(ana); await ready(ana); await ana.fill('#note', 'internal note: margin is tight'); await ana.click('#note-form button'); await has(ana, '#notes', 'margin is tight');

  // Share one coating: name, own passphrase, copy, invite.
  await ana.click('#share'); await ana.waitForSelector('.t-share');
  check('only the open coating is ticked', await ana.locator('.t-ticks input:checked').count() === 1 && await ana.locator('.t-ticks input').count() === 2 && /Lens AR/.test(await ana.locator('.t-ticks label:has(input:checked)').textContent()));
  await ana.fill('.t-share input[type=text]', 'Lens for Blue Camera'); await shot(ana, 'p1-share'); await ana.click('.t-share button[type=submit]');
  await ana.waitForSelector('.acct-company-key'); check('a project gets its own passphrase', /Choose the project passphrase/.test(await ana.textContent('.acct-company-key')) && /Do not use your company passphrase/.test(await ana.textContent('.acct-company-key')));
  await ana.click('.acct-company-key button:has-text("Cancel")'); await ana.waitForSelector('.acct-company-key', { state: 'detached' }); await ana.waitForTimeout(300);
  check('without a passphrase no empty project is left', JSON.stringify(await mock('team')).indexOf('Blue Camera') < 0 && await ana.locator('.t-share').count() === 1 && await ana.isEnabled('.t-share button[type=submit]'));
  await ana.click('.t-share button[type=submit]'); await ana.waitForSelector('.acct-company-key'); await phrase(ana, PROJECT);
  await has(ana, '.t-share h2', 'Guests of “Lens for Blue Camera”'); check('the copy is confirmed', /1 coating copied to “Lens for Blue Camera”/.test(await ana.textContent('#status')), await ana.textContent('#status'));
  const inviteGuest = async (mail, role) => { await ana.fill('.t-share input[type=email]', mail); await ana.fill('.t-share label:has-text("Their company") input', 'Blue Camera'); await ana.selectOption('.t-share form select', role); await ana.click('.t-share button:has-text("Make an invitation link")'); await has(ana, '.t-share .acct-list', mail); return ana.locator('.t-share .acct-invite-link input').inputValue(); };
  await ana.fill('.t-share input[type=email]', 'gus@camera.invalid'); await ana.click('.t-share button:has-text("Make an invitation link")');
  check('a guest needs a company name', /Write the company of the guest/.test(await ana.textContent('.t-share [role=alert]')));
  const toGus = await inviteGuest('gus@camera.invalid', 'member'), toHana = await inviteGuest('hana@camera.invalid', 'commenter'); await shot(ana, 'p2-guests');
  await ana.click('.t-share button:has-text("Close")');

  // Gus can edit.
  const gus = await person('gus@camera.invalid', toGus); await gus.waitForURL(/team\.html/); await gus.waitForSelector('#gate:not([hidden])');
  check('after joining, a guest lands on the project', /Open “Lens for Blue Camera”/.test(await gus.textContent('#gate')) && /contact at Fern Optics/.test(await gus.textContent('#gate')));
  await gus.click('#gate-actions button'); await phrase(gus, HOST); await has(gus, '.acct-company-key [role=alert]', 'not the project passphrase'); await phrase(gus, PROJECT); await ready(gus);
  const seen = await text(gus);
  check('a guest sees the shared coating and nothing else of the company', /Lens AR/.test(seen) && !/Secret mirror|internal|margin is tight|ben/i.test(seen) && await gus.locator('#versions li').count() === 1, seen.slice(0, 600));
  check('the page says who can read', /Shared with you by Fern Optics/.test(await gus.textContent('#place')) && /Fern Optics can read it/.test(await gus.getAttribute('#note', 'placeholder')));
  check('a guest has no way to invite, share or manage', !await gus.isVisible('#guests') && !await gus.isVisible('#share') && !await gus.isVisible('#manage'));
  await gus.fill('#note', 'We need less than 0.5 % at 680 nm.'); await gus.click('#note-form button'); await has(gus, '#notes', 'less than 0.5 %');
  await gus.click('#open'); await gus.waitForFunction(() => /Opened “Lens AR”/.test(document.body.innerText)); await gus.evaluate(h => { location.hash = h; }, design(BETTER)); await gus.waitForTimeout(600);
  await gus.click('#account-work button:has-text("Save to account")'); await gus.waitForSelector('.acct-dialog input'); await gus.fill('.acct-dialog label:has-text("What did you change") input', 'Try this one'); await gus.click('.acct-dialog button:has-text("Save changes")');
  await gus.waitForFunction(() => /Saved “Lens AR” to Lens for Blue Camera/.test(document.body.innerText)); check('a guest who can edit saves a new version', true);

  // Hana can comment. She has not turned on saving: one click on the page is enough.
  const hana = await person('hana@camera.invalid', toHana, false); await hana.waitForURL(/team\.html/); await hana.click('#gate-actions button'); await phrase(hana, PROJECT); await ready(hana);
  check('notes ask for the storage choice in place', !await hana.isVisible('#note-form') && /encrypted in this browser first/.test(await hana.textContent('#note-off')));
  await hana.click('#note-off button'); await hana.waitForSelector('#note-form:not([hidden])'); await hana.fill('#note', 'Agreed with Gus.'); await hana.click('#note-form button'); await has(hana, '#notes', 'Agreed with Gus');
  check('a commenter cannot bring back a version or delete others’ notes', await hana.locator('#versions button:has-text("Bring back")').count() === 0 && await hana.locator('#notes button').count() === 1);
  await hana.goto(BASE + '/coating.html' + design(FIRST)); await hana.click('#account-work button:has-text("Save to account")'); await hana.waitForSelector('.acct-dialog input');
  check('a commenter cannot save into the project', await hana.locator('.acct-dialog select').count() === 0);

  // Ben, a colleague at the host: only the company passphrase.
  const ben = await person('ben@films.invalid', toBen); await ben.waitForSelector('.acct-org h3');
  check('the account page lists the project', /Lens for Blue Camera\s*Project of Fern Optics/.test(await ben.textContent('#org-list')), await ben.textContent('#org-list'));
  await team(ben); await ben.click('#gate-actions button'); await phrase(ben, HOST); await ready(ben); await ben.selectOption('#company', { label: 'Lens for Blue Camera' }); await has(ben, '#versions', 'Try this one');
  check('a colleague opens the project without its passphrase', await ben.locator('.acct-company-key').count() === 0 && /open to Blue Camera/.test(await ben.textContent('#place')));
  check('a colleague who is not an admin cannot manage guests', !await ben.isVisible('#guests'));

  // Ana sees who is outside, and a link opens the right place.
  await team(ana); await ready(ana); await has(ana, '#notes', 'Agreed with Gus');
  check('guests are named with their company', /gus Blue Camera/.test(await ana.textContent('#versions')) && /hana Blue Camera/.test(await ana.textContent('#notes')) && /Blue Camera can read it/.test(await ana.getAttribute('#note', 'placeholder')), await ana.textContent('#versions'));
  await ana.click('#versions button:has-text("Compare")'); await ana.waitForTimeout(400); await shot(ana, 'p3-project');
  await ana.click('#link'); const link = await ana.evaluate(() => navigator.clipboard.readText());
  await ana.selectOption('#company', { label: 'Fern Optics' }); await has(ana, '#items', 'Secret mirror');
  check('the original in the company did not change', await (async () => { await ana.click('#items button:has-text("Lens AR")'); await ready(ana); await has(ana, '#notes', 'margin is tight'); return await ana.locator('#versions li').count() === 1; })());
  await team(ana, new URL(link).hash); await ready(ana); check('a copied link opens the project by itself', /Project of Fern Optics/.test(await ana.textContent('#place')));

  // Add the second coating to the same project.
  await ana.selectOption('#company', { label: 'Fern Optics' }); await has(ana, '#items', 'Secret mirror'); await ana.click('#items button:has-text("Secret mirror")'); await ana.click('#share');
  await ana.selectOption('.t-share select', { label: 'Lens for Blue Camera' }); check('an existing project needs no new name', !await ana.isVisible('.t-share label:has-text("Project name")'));
  await ana.click('.t-share button[type=submit]'); await has(ana, '#items', 'Secret mirror'); await has(ana, '#place', 'Project of Fern Optics'); check('a coating can be added to a project later', await ana.locator('#items li').count() === 2);

  // Remove Hana, then a new passphrase: Gus is asked again, Ben is not, nobody needs the old one.
  await ana.click('#guests'); await has(ana, '.t-share .acct-list', 'hana@camera.invalid'); await ana.click('.t-share li:has-text("hana@") button:has-text("Remove")'); await ana.waitForFunction(() => !/hana@/.test(document.querySelector('.t-share .acct-list').textContent));
  await team(hana); await hana.waitForSelector('#gate:not([hidden])'); check('a removed guest sees nothing', /Start with your company/.test(await hana.textContent('#gate')) && !/Lens AR/.test(await text(hana)));
  await ana.click('.t-share button:has-text("New passphrase")'); await ana.waitForSelector('.acct-company-key'); check('the host needs no old project passphrase', !/Current passphrase/.test(await ana.textContent('.acct-company-key')));
  await phrase(ana, NEXT); await has(ana, '#status', 'new project passphrase is set');
  await team(gus); await gus.click('#gate-actions button'); await phrase(gus, PROJECT); await has(gus, '.acct-company-key [role=alert]', 'not the project passphrase'); await phrase(gus, NEXT); await ready(gus); await gus.click('#items button:has-text("Lens AR")'); await has(gus, '#versions', 'Try this one'); check('the new passphrase opens earlier work', true);
  await team(ben, new URL(link).hash); await has(ben, '#versions', 'Try this one'); check('colleagues are not asked again', await ben.locator('.acct-company-key').count() === 0);

  const stored = JSON.stringify([await mock('rows'), await mock('team'), sent]);
  check('no design, note, reason, passphrase or project key is readable by the service', !/Ta2O5|127\.8|margin is tight|less than 0\.5|Try this one|opal river|quiet harbour|amber valley|"keys":\s*\{/.test(stored));
  await gus.setViewportSize({ width: 375, height: 812 }); await gus.waitForTimeout(400);
  check('phone width: nothing wider than the screen', await gus.evaluate(() => document.documentElement.scrollWidth <= innerWidth), await gus.evaluate(() => document.documentElement.scrollWidth));
  if (pics) await gus.screenshot({ path: path.join(pics, 'p4-phone.png'), fullPage: true });
  await gus.click('#about-project >> xpath=../summary'); await gus.click('#leave'); await gus.waitForFunction(() => /Start with your company/.test(document.querySelector('#gate').textContent)); check('a guest can leave', true);
  await ana.click('#guests'); await ana.click('.t-share button:has-text("Delete the project")'); await has(ana, '#status', 'is deleted'); await has(ana, '#items', 'Secret mirror');
  check('deleting the project keeps the originals', await ana.locator('#items li').count() === 2 && !/Blue Camera/.test(JSON.stringify((await mock('team')))));
  check('no page errors', !errors.length, errors.join(' | '));
} catch (e) { check('ran to the end', false, e.stack + '\n' + errors.join('\n')); if (pics && browser) { let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(pics, `fail-${i++}.png`) }).catch(() => {}); } }
finally { if (browser) await browser.close(); }
const bad = results.filter(r => !r.ok).length;
console.log(JSON.stringify({ status: bad ? 'failed' : 'passed', check: 'Shared projects', tests: results.length, failed: bad }));
process.exit(bad ? 1 : 0);
