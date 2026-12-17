import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import path from "node:path";
const {chromium}=createRequire(import.meta.url)("playwright");
const site=fileURLToPath(new URL("../",import.meta.url));
const base="https://atlas.test/atlas.html";
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
try{
  const p=await browser.newPage({viewport:{width:1376,height:960},reducedMotion:"reduce"});
  p.setDefaultTimeout(4500);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  let fail=false;
  await p.route("**/*",route=>{
    const url=new URL(route.request().url()),file=path.resolve(site,url.pathname.slice(1));
    if(!file.startsWith(site)||url.origin!=="https://atlas.test")return route.abort();
    if(fail&&url.pathname.endsWith(".bin"))return route.fulfill({status:404,body:""});
    return route.fulfill({path:file});
  });
  const click=id=>p.locator("#"+id).click();
  const wait=id=>p.locator("#"+id).waitFor({state:"visible"});
  const label=id=>p.locator("#"+id).textContent();
  const go=async()=>{await click("rg-find");await wait("rg-list");};
  const shot=async n=>{if(process.env.RING_SHOTS)await p.screenshot({path:path.join(process.env.RING_SHOTS,n+".png"),fullPage:true});};
  await p.goto(base+"#rings");
  await wait("rg-list");
  assert(await p.evaluate(()=>{const ids=[...document.querySelectorAll("[id]")].map(e=>e.id);return new Set(ids).size===ids.length;}));
  await shot("ring-desktop");
  assert.equal(await label("rg-rate"),"63.6%");
  assert.equal(await label("rg-worst"),"5.517 nm");
  await click("rg-vector");await wait("rg-list");
  assert(await p.locator("#rg-target").isDisabled());
  assert.equal(await label("rg-rate"),"53.7%");
  assert.equal(await label("rg-radius"),"4.941 µm");
  await p.reload();await wait("rg-list");
  assert.equal(await label("rg-worst"),"6.451 nm");
  await shot("ring-vector");
  await click("rg-guard");await go();
  /* Applying the search selects rank one. */
  assert.equal(await label("rg-rate"),"92.6%");
  assert.match(await label("rg-odd"),/Possible bound odd mode/);
  await click("rg-reset");await wait("rg-list");
  assert(await p.locator("#rg-target").isEnabled());
  await click("rg-method");await wait("rg-info");await p.keyboard.press("Escape");
  await click("rg-test");await wait("rg-answer");await p.keyboard.press("Escape");
  await p.locator("#rg-map").press("ArrowUp");
  assert.match(await label("rg-read"),/Δh \+1/);
  await click("rg-guard");await go();
  assert.equal(await label("rg-rate"),"97.5%");
  await click("rg-next");
  await p.locator("#rg-rows button").nth(2).click();
  const link=p.url(),selected=await label("rg-selected");
  assert.match(selected,/#9/);
  await p.reload();await wait("rg-list");assert.equal(await label("rg-selected"),selected);
  await click("multipoles");await wait("analysis");await click("rings-link");await wait("rg-list");
  assert.equal(p.url(),link);
  for(const id of ["rg-csv","rg-grid","rg-studio","rg-gds"]){
    await click(id);await p.locator(".acct-export-prompt").waitFor();await p.keyboard.press("Escape");
  }
  await p.fill("#rg-target","1700");await click("rg-find");assert(await p.isHidden("#rg-list"));
  fail=true;await p.fill("#rg-target","1531");await click("rg-find");
  await p.waitForFunction(()=>document.querySelector("#rg-empty").textContent.includes("Could not read"));
  fail=false;await go();
  await p.selectOption("#rg-depth","120");await go();assert.equal(await label("rg-num"),"· 49");
  await click("rg-reset");await wait("rg-list");
  for(const width of [1024,840,821,768,560,390,320]){
    await p.setViewportSize({width,height:800});
    await p.waitForTimeout(100);
    if([390,768].includes(width))await shot("ring-"+width);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Overflow at "+width);
    assert(await p.evaluate(()=>[...document.querySelectorAll(".rg-controls input")].every(e=>e.clientWidth>16||e.type==="checkbox")));
  }
  await click("predict-link");await wait("spectrum");
  await click("rings-link");await wait("rg-list");
  assert.deepEqual(errors,[]);
  console.log("Ring UI passed including navigation, filter, errors, keyboard, guest gates and responsive layouts.");
}finally{await browser.close();}
