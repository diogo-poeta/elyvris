import {defaults, readSettings, designHash, screen, parseTile, csv, layout, sampleCsv, studioProject, vectorTile} from "./rings-engine.js?v=1";
import {vectorData} from "./rings-vector.js?v=1";
import {markup} from "./rings-view.js?v=1";
import {drawMap,drawRing} from "./rings-charts.js?v=1";
import "./studio-gds.js?v=2";

const el=id=>document.getElementById("rg-"+id);
const text=(id,value)=>{el(id).textContent=value;};
const pct=g=>(g.passed*100/g.total).toFixed(1)+"%";
const batch=6;
let ready=false, request=0, settings, result, chosen, start=0, cached;
async function loadTile(target){
  if(cached?.target===target) return cached.tile;
  const response=await fetch("./ring-data/"+target+".bin");
  if(!response.ok) throw Error("Could not load the sweep.");
  const tile=parseTile(await response.arrayBuffer(),target);
  cached={target,tile};
  return tile;
}
function remember(){
  const hash=designHash(settings);
  document.getElementById("rings-link").hash=hash;
  if(!document.getElementById("rings").hidden) history.replaceState(null,"",hash);
}
function range(){
  text("dw-label","±"+el("dw").value+" nm");
  text("dh-label","±"+el("dh").value+" nm");
  const t=+el("target").value,b=+el("band").value;
  text("range",el("target").validity.valid&&el("band").validity.valid?
    "Accept "+(t-b).toFixed(1)+" to "+(t+b).toFixed(1)+" nm.":"Check the wavelength and shift.");
}
function setInputs(s){
  el("target").disabled=s.vector;
  el("dw").max=el("dh").max=s.vector?5:10;
  el("depth").querySelector('[value="140"]').disabled=s.vector;
  el("fast").setAttribute("aria-pressed",String(!s.vector));
  el("vector").setAttribute("aria-pressed",String(s.vector));
  text("model",s.vector?"Vector modes at 1550 nm · 5 nm mesh · same slab filter":"Effective-index model · 41 target wavelengths");
  text("domain",s.vector?"1550 nm only · fixed order 52":"1530–1570 nm · fixed order 52");
  for(const name of ["target","band","dw","dh","depth"]) el(name).value=s[name];
  el("guard").checked=s.guard;
  range();
}
function inputs(){
  const values={...defaults,vector:el("target").disabled};
  for(const name of ["target","band","dw","dh","depth"]){
    if(!el(name).reportValidity()) return null;
    values[name]=+el(name).value;
  }
  values.guard=el("guard").checked;
  return values;
}
function refreshList(){
  const {ranked}=result;
  const rows=el("rows");
  rows.replaceChildren();
  ranked.slice(start,start+batch).forEach((g,j)=>{
    const row=rows.insertRow();
    const cell=row.insertCell();
    const button=document.createElement("button");
    button.type="button";
    button.textContent="#"+(start+j+1);
    button.setAttribute("aria-label","Inspect rank "+(start+j+1)+", width "+g.width+" nm, etch "+g.depth+" nm");
    button.setAttribute("aria-pressed",String(g===chosen));
    cell.append(button);
    for(const val of [g.width+" nm",g.depth+" nm",(g.radius/1000).toFixed(3)+" µm",pct(g),
      (g.worst/1000).toFixed(3)+" nm",g.flags+" / "+g.total]) row.insertCell().textContent=val;
    row.classList.toggle("rg-active",g===chosen);
    row.onclick=()=>{
      select(g);
      el("view").scrollIntoView({block:"nearest"});
    };
  });
  el("prev").disabled=!start;
  el("next").disabled=start+batch>=ranked.length;
  text("page",(start+1)+"–"+Math.min(start+batch,ranked.length)+" of "+ranked.length);
}
function select(g){
  chosen=g;
  settings.pick=g.id;
  remember();
  const rank=result.ranked.indexOf(g)+1;
  text("selected","#"+rank+" · "+g.width+" nm rib · "+g.depth+" nm etch");
  el("best").disabled=rank===1;
  text("rate",pct(g));
  text("count",g.passed+" of "+g.total+" cases");
  text("worst",(g.worst/1000).toFixed(3)+" nm");
  text("bounds",(settings.target+g.low/1000).toFixed(2)+"–"+(settings.target+g.high/1000).toFixed(2)+" nm");
  text("radius",(g.radius/1000).toFixed(3)+" µm");
  drawRing(el("drawing"),g);
  drawMap(el("map"),el("read"),g,settings);
  const ref=result.baseline;
  text("compare","At the same target, the 450 nm rib with a 120 nm etch passes "+pct(ref)+
    " of cases"+(ref.flags?" and raises a mode flag.":"."));
  text("odd","");
  el("audit").hidden=!settings.vector;
  if(settings.vector){
    const fast=result.fast[g.id];
    text("compare","The fast screen puts "+pct(fast)+" in band at a radius of "+(fast.radius/1000).toFixed(3)+
      " µm. The vector radius differs by "+(g.radius-fast.radius).toFixed(1)+" nm.");
    const [middle,wide]=g.check.edge.slice(1);
    const verdict=wide<=0?"No bound odd mode resolved in the widest window.":
      middle<=0?"Odd-mode result changes with window size. Check confinement.":
      "Possible bound odd mode in both wider windows.";
    text("odd",verdict+" Nominal check only.");
    text("audit-note","For eight ±5 nm axis and corner cases, refining the mesh from 5 to 2.5 nm changed the predicted shifts by at most "+
      g.check.meshDelta.toFixed(3)+" nm. Doubling the window width at 10 nm resolution changed them by at most "+
      g.check.windowDelta.toFixed(3)+" nm. The retuned radius changed by "+g.check.radiusDelta.toFixed(3)+
      " nm on mesh refinement. These differences are numerical checks, not error bounds.");
  } else {
    const vector=result.vectors?.find(row=>row.id===g.id);
    if(vector) text("odd","Vector check for this rib gives "+pct(vector)+" in band at a retuned radius of "+(vector.radius/1000).toFixed(3)+" µm.");
  }
  text("flag",g.flags?g.flags+" of "+g.total+" cases may support a higher mode. Check before use.":
    (settings.vector?"No slab flags in this grid. Check the bent ring next.":"No higher-mode flags in this grid. Verify with a vector solver."));
  el("flag").classList.toggle("rg-caution",Boolean(g.flags));
  text("notice","");
  const focused=el("rows").contains(document.activeElement);
  refreshList();
  if(focused) el("rows").querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
function clear(message){
  result=chosen=null;
  el("list").hidden=el("detail").hidden=true;
  el("empty").hidden=false;
  text("empty",message);
  text("status","");
}
async function run(s){
  const token=++request;
  clear("Loading "+s.target+" nm…");
  try{
    const tile=await loadTile(s.target);
    if(token!==request) return;
    settings={...s};
    const designs=s.vector?vectorTile(tile,vectorData):tile;
    result=screen(designs,s);
    if(s.vector) result.fast=screen(tile,s).rows;
    else if(s.target===1550&&s.dh<=5&&s.dw<=5) result.vectors=screen(vectorTile(tile,vectorData),s).rows;
    const {ranked}=result;
    if(!ranked.length){
      settings.pick=-1;
      remember();
      clear("No candidate survives the mode filter. Try another etch depth, reduce the error bounds or include flagged designs for inspection.");
      return;
    }
    const index=Math.max(0,ranked.findIndex(g=>g.id===s.pick));
    start=Math.floor(index/batch)*batch;
    el("empty").hidden=true;
    el("detail").hidden=el("list").hidden=false;
    text("num","· "+ranked.length);
    text("ranknote","Highest in-band fraction first, then lowest worst shift. Select a row to inspect it.");
    const eligible=designs.filter(g=>!s.depth||g.depth===s.depth).length;
    text("status",ranked.length+" of "+eligible+" designs included.");
    select(ranked[index]);
  }catch(error){
    if(token===request){
      clear("Could not read the "+s.target+" nm sweep. Check the connection and try Find designs again.");
      console.error(error);
    }
  }
}
function file(name,body,type){
  const url=URL.createObjectURL(new Blob([body],{type}));
  const link=document.createElement("a");
  link.href=url; link.download=name; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function wire(bind){
  for(const dialog of document.querySelectorAll("#rings dialog")){
    dialog.querySelector("[data-close]").onclick=()=>dialog.close();
    dialog.onclick=e=>{if(e.target===dialog) dialog.close();};
  }
  el("method").onclick=()=>el("info").showModal();
  el("test").onclick=()=>el("feedback").showModal();
  el("reply").onclick=async()=>{
    el("answer").select();
    if(!el("answer").value.trim()){text("reply-status","Write a reply first.");return;}
    try{await navigator.clipboard.writeText(el("answer").value);text("reply-status","Copied. Paste into your original conversation.");}
    catch{ text("reply-status","Copy the selected reply manually."); }
  };
  el("answer").oninput=()=>text("reply-status","");
  document.querySelector("#rings .rg-controls").oninput=()=>{
    ++request;
    range();
    clear("Select Find designs to apply the new settings.");
  };
  el("reset").onclick=()=>{setInputs(defaults);run(defaults);};
  function changeModel(vector){
    const s=inputs()||{...defaults};
    s.vector=vector;
    if(vector){
      s.target=1550;
      s.dh=Math.min(5,s.dh);
      s.dw=Math.min(5,s.dw);
      if(s.depth===140) s.depth=0;
    }
    s.pick=chosen?.id??-1;
    setInputs(s);
    run(s);
  }
  el("fast").onclick=()=>changeModel(false);
  el("vector").onclick=()=>changeModel(true);
  el("find").onclick=async()=>{
    const s=inputs();
    if(!s) return;
    await run(s);
    if(matchMedia("(max-width:820px)").matches) el("view").scrollIntoView({block:"start"});
  };
  document.querySelector("#rings .rg-controls").onkeydown=e=>{
    if(e.key==="Enter"&&e.target.tagName==="INPUT"){e.preventDefault();el("find").click();}
  };
  el("next").onclick=()=>{start+=batch;refreshList();};
  el("prev").onclick=()=>{start-=batch;refreshList();};
  el("best").onclick=()=>{start=0;select(result.ranked[0]);};
  el("share").onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href);text("notice","Design link copied.");}
    catch{ text("notice","Copy the current address to share the selected design."); }
  };
  bind(el("csv"),()=>{
    if(result?.ranked.length) file("elyvris-rings-"+(settings.vector?"vector-":"")+settings.target+".csv",csv(result.ranked,settings),"text/csv");
  });
  bind(el("grid"),()=>{
    if(chosen) file("ring-"+(settings.vector?"vector-":"")+settings.target+"-samples.csv",sampleCsv(chosen,settings),"text/csv");
  });
  bind(el("studio"),()=>{
    if(chosen) file("ring-"+(settings.vector?"vector-":"")+settings.target+".elyvris.json",JSON.stringify(studioProject(chosen,settings),null,2),"application/json");
  });
  bind(el("gds"),()=>{
    if(!chosen) return;
    const name=(settings.vector?"vec_":"ring_")+settings.target+"_w"+chosen.width+"_h"+chosen.depth;
    const data=globalThis.ElyvrisGds.write(layout(chosen),{name});
    if(data.dropped||data.polygons!==2){text("notice","Could not write both ring halves.");return;}
    file(name+".gds",data.bytes,"application/octet-stream");
  });
}
export function openRings(hash){
  if(!ready){
    document.getElementById("rings").innerHTML=markup;
    wire(window.AccountExports.bind);
    ready=true;
  }
  const s=readSettings(hash);
  setInputs(s||defaults);
  if(s) run(s);
  else {++request;clear("Invalid design link. Select Reset to load the example.");}
}
