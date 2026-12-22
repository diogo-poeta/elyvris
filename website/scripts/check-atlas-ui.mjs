// Run with Node and Playwright's Chromium. All requests are served from this checkout.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const site = fileURLToPath(new URL("../", import.meta.url));
const base = "https://atlas.test/atlas.html";
const initial = { p: "Si_Green2008", m: "air", r: 100 };
const link = data => base + "#d=" + encodeURIComponent(JSON.stringify(data));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  const errors = [], datasets = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    const file = path.resolve(site, url.pathname.slice(1));
    if (url.origin !== new URL(base).origin || !file.startsWith(site)) return route.abort();
    if (url.pathname.startsWith("/atlas-data/")) datasets.push(file);
    return route.fulfill({ path: file });
  });
  const click = selector => page.locator(selector).click();
  const close = () => page.keyboard.press("Escape");
  async function checkView(id) {
    await page.waitForFunction(id => {
      const canvases = [...document.querySelectorAll(".plot canvas:not(.overlay)")].filter(c => c.clientWidth);
      return canvases.length === 1 && canvases[0].id === id && canvases[0].width === canvases[0].clientWidth;
    }, id);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.goto(base + "#resonances");
  await page.waitForSelector(".mode-lobe");
  assert.equal(await page.locator(".mode-lobe").count(), 6);
  assert.equal(await page.locator(".glance-table tbody tr").count(), 14);
  await page.waitForFunction(() => document.getElementById("scan-q").textContent === "9.62");
  assert.equal(await page.textContent("#scan-wl"), "771 nm");
  await click('.wl[data-wl="666"]');
  assert.equal(await page.textContent("#scan-r"), "130 nm");
  assert.equal(await page.locator(".sc-badge.mark-a").count(), 1);
  const guideSize = page.viewportSize();
  for (const width of [320, 375, 414, 768, 1366]) {   // the A and K badges must stay clear of the channel labels
    await page.setViewportSize({ width, height: 844 });
    await page.waitForFunction(() => {
      const svg = document.getElementById("scan-spec").getBoundingClientRect(), box = document.getElementById("scan").getBoundingClientRect();
      return svg.right <= box.right && box.right <= innerWidth;
    });
    for (const [wl, radius] of [[574, "100 nm"], [666, "130 nm"]]) {
      const button = page.locator(`.wl[data-wl="${wl}"]`);
      await button.evaluate(e => e.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.waitForTimeout(300);   // the figure follows the scroll first, then the button
      await button.evaluate(e => e.click());
      await page.waitForFunction(([w, r]) => document.getElementById("scan-wl").textContent === w && document.getElementById("scan-r").textContent === r && document.querySelector(".sc-badge"), [`${wl} nm`, radius]);
      assert.equal(await page.evaluate(() => {
        const boxes = selector => [...document.querySelectorAll(selector)].map(e => e.getBoundingClientRect());
        const badges = boxes(".sc-badge"), tags = boxes(".sc-tag");
        return badges.flatMap(a => tags.filter(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length;
      }), 0, `a badge covers a label at ${width} px, radius ${radius}`);
    }
  }
  await page.setViewportSize(guideSize);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await click("#multipoles");
  await page.locator("#analysis img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  assert.deepEqual(datasets.map(file => path.basename(file)), ["Si_Green2008__air.json"]);
  assert.ok(await page.isHidden("#prediction"));
  await click('[aria-controls="sphere-example"]');
  assert.ok(await page.isVisible("#sphere-example"));
  await click("#predict-link");
  await page.waitForURL(link(initial));
  await checkView("spectrum");
  assert.equal(await page.textContent("#st-peak"), "770 nm");
  assert.equal(await page.locator("#spec-readout > span").count(), 3);
  assert.ok(await page.locator(".results").evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
  await click("#curves-open");
  await click("#curve-list li:nth-child(2) label");
  await close();
  assert.equal(await page.locator("#spec-readout > span").count(), 4);
  await click("#tags-toggle");
  await click("#log-toggle");
  await click("#open-features");
  assert.equal(await page.locator("#spec-labels li").count(), 15);
  await close();
  await click("#chart-map");
  await checkView("map");
  await page.locator("#map").click({ position: { x: 200, y: 80 } });
  const radius = await page.inputValue("#radius-num");
  assert.notEqual(radius, "100");
  await click("#map-markers");
  await click("#show-ana");
  await close();
  const box = await page.locator("#map").boundingBox();
  await page.mouse.move(box.x + 120, box.y + 35);
  await page.mouse.down();
  await page.mouse.move(box.x + 270, box.y + 115, { steps: 4 });
  await page.mouse.up();
  await click("#see-spectrum");
  await click("#zoom-reset");
  assert.equal(await page.inputValue("#radius-num"), radius);
  await click("#cmp-on");
  await page.waitForSelector("#spec-readout > span:nth-child(6)");
  await click("#chart-nk");
  await checkView("nk");
  await page.waitForFunction(() => decodeURIComponent(location.hash).includes('"v":"nk"'));   // written 250 ms after the last change
  const shared = page.url();
  await click("#multipoles");
  await page.waitForSelector("#analysis");
  assert.ok(await page.isHidden("#prediction"));
  await click("#predict-link");
  await checkView("nk");
  assert.equal(page.url(), shared);
  await page.reload();
  await checkView("nk");
  await page.waitForSelector("#nk-legend .k-b");
  assert.equal(await page.inputValue("#radius-num"), radius);
  await page.goto(link(initial));
  await checkView("spectrum");
  await page.waitForFunction(() => document.getElementById("st-peak").textContent === "770 nm");
  assert.equal(await page.isChecked("#cmp-on"), false);
  assert.equal(await page.locator("#valid-rows tr").count(), 0);
  await click('[data-open="method"]');
  await click("#validation summary");
  await page.waitForFunction(() => document.getElementById("valid-tag").textContent === "20/20 pass");
  await close();
  await click("#spec-csv");
  await page.waitForSelector(".acct-export-prompt");
  await click(".acct-export-prompt button");
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [view, canvas] of [["map", "map"], ["nk", "nk"], ["spec", "spectrum"]]) {
      await click("#chart-" + view);
      await checkView(canvas);
    }
    if (width <= 390) {
      await click("#edit-sphere");
      await page.selectOption("#medium", "water");
      await page.waitForURL(link({ ...initial, m: "water" }));
      await click("#edit-sphere");
      await checkView("spectrum");
    }
  }
  assert.deepEqual(errors, []);
  console.log("Atlas tools, sphere links, chart controls, validation, guest export and responsive layouts passed.");
} finally {
  await browser.close();
}
