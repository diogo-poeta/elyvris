// Standalone research copy, distinct from the hosted Atlas with account controls.
// Usage: node website/scripts/build-rings.mjs path/to/Elyvris-Rings.html
import {readFileSync,writeFileSync} from "node:fs";
const output=process.argv[2];
if(!output?.endsWith(".html"))throw Error("Supply a destination HTML file.");
const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
const sheets=["theme.css","atlas.css","rings.css"].map(read).join("\n");
const samples={};
for(let n=1530;n<=1570;n++){
  samples[n]=readFileSync(new URL("../ring-data/"+n+".bin",import.meta.url)).toString("base64");
}
const mark="data:image/svg+xml;base64,"+Buffer.from(read("assets/brand/elyvris-mark-light.svg")).toString("base64");
const js=["studio-gds.js","rings-engine.js","rings-vector.js","rings-charts.js","rings-view.js","rings.js"].map(read)
  .join("\n").replace(/^import .*$/gm,"").replace(/^export /gm,"")
  .replace('href="studio.html"','href="https://diogo-poeta.github.io/elyvris/studio.html"')
  .replace(/const response=await fetch[\s\S]*?const tile=parseTile\(await response.arrayBuffer\(\),target\);/,
    "const tile=parseTile(Uint8Array.from(sweeps[target] ? atob(sweeps[target]) : '',c=>c.charCodeAt(0)).buffer,target);")
  .replace("wire(window.AccountExports.bind);","wire((button,fn)=>button.onclick=fn);")
  .replace("Copy design link","Copy design code")
  .replace("navigator.clipboard.writeText(location.href)","navigator.clipboard.writeText(location.hash)")
  .replace("Design link copied.","Code copied. Append the code to another copy’s file address to restore this design.")
  .replace("Copy the current address to share the selected design.","Copy the part of the address beginning with #d=.");
if(js.includes("await fetch") || js.includes("window.AccountExports")) throw Error("Standalone adapter mismatch.");
const html=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>Elyvris · Silicon microrings</title>
<style>${sheets}
.offline-head{display:flex;align-items:center;gap:12px;padding:20px 0;margin-bottom:24px;border-bottom:1px solid var(--line)}
.offline-head span{margin-left:auto;font-size:13px;color:var(--text-2)}
.offline-head h1{font-size:26px}.offline-head a{color:inherit;text-decoration:none}
.offline-tail{font-size:13px;color:var(--text-2);padding:24px 0}
</style>
<main class="atlas"><div class="wrap"><div class="offline-head">
<img src="${mark}" width="27" alt=""><h1><a href="#rings" id="rings-link">Elyvris</a></h1>
<span>Atlas · Offline research edition</span></div>
<div id="rings"></div><footer class="offline-tail">Diogo Poeta · 2026 · <a href="https://github.com/diogo-poeta/elyvris">Elyvris on GitHub</a> · GPU sweeps RNG1 and VEC1</footer></div></main>
<script>
const sweeps=${JSON.stringify(samples)};
${js}
function route(){openRings(location.hash||"#rings");}
window.addEventListener("hashchange",route);
route();
</script></html>`;
writeFileSync(output,html);
console.log("Wrote",output,Buffer.byteLength(html),"bytes");
