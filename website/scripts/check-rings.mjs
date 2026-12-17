import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {vectorTile} from "../rings-engine.js";
import {vectorData} from "../rings-vector.js";
import {parseTile, defaults, screen, designHash, readSettings, csv, layout, reference, sampleCsv, studioProject} from "../rings-engine.js";
const gds = createRequire(import.meta.url)("../studio-gds.js");
const tile = t => parseTile(new Uint8Array(readFileSync(new URL("../ring-data/"+t+".bin",import.meta.url))).buffer,t);
let total=0;
for(let target=1530;target<=1570;target++){
  const data=tile(target);
  assert.equal(data.length,147);
  for(const g of data){
    for(let i=-10;i<=10;i++) for(let j=-10;j<=10;j++){
      const p=g.point(i,j);
      assert(Math.abs(p.pm)<30000);
      if(i<10) assert(p.pm<g.point(i+1,j).pm);
      if(j<10) assert(p.pm>g.point(i,j+1).pm);
      total++;
    }
  }
  for(const guard of [true,false]){
    const s={...defaults,guard,target,dw:10,dh:10};
    const {ranked}=screen(data,s);
    if(!guard) assert.equal(ranked.length,147);
    for(const [k,g] of ranked.entries()){
      assert.equal(g.total,441);
      assert(g.passed>=1 && g.passed<=441);
      assert(!guard||!g.flags);
      assert(g.worst===Math.max(-g.low,g.high));
      if(k) assert(ranked[k-1].passed>=g.passed);
    }
    assert.deepEqual(readSettings(designHash(s)),s);
  }
}
assert.equal(readSettings("#d=rings1.1530_3000_0_-4_0_1_100"),null);
assert.throws(()=>parseTile(new ArrayBuffer(16),1550));
const a=tile(1550);
const vs={...defaults,vector:true};
const vectors=vectorTile(a,vectorData);
const vr=screen(vectors,vs);
assert.equal(vectors.length,6);
assert.deepEqual(readSettings(designHash(vs)),vs);
assert.equal(readSettings(designHash({...vs,target:1551})),null);
assert.deepEqual(vr.rows.map(g=>g.passed),[65,112,66,52,58,85]);
assert.equal(vr.ranked[0].width,455);
assert.equal(vr.ranked[0].worst,6451);
assert.equal(vr.ranked[0].point(0,-5).pm,5092);
for(const g of vr.rows){
  assert(Math.abs(g.radius-a[g.id].radius)<120);
  assert(g.check.meshDelta<0.12 && g.check.windowDelta<0.01);
  assert.equal(g.flags,screen(a,defaults).rows[g.id].flags);
  assert.equal(g.point(0,0).pm,0);
}
assert(csv(vr.ranked,vs).includes("VEC1,1550"));
const b=a[reference];
assert.equal(b.width,450);
assert.equal(b.depth,120);
assert(Math.abs(b.radius-4966.31516)<1e-4);
assert.equal(b.point(0,-5).pm,4501);
assert.equal(b.point(0,5).pm,-4487);
assert.equal(b.point(-5,0).pm,-1559);
assert.equal(b.point(5,0).pm,1535);
const {ranked,baseline}=screen(a,defaults);
assert.equal(baseline.worst,6139);
assert.equal(baseline.total,121);
assert.equal(sampleCsv(b,defaults).trim().split("\r\n").length,122);
const [slab,rib]=studioProject(b,defaults).shapes;
assert.equal(slab.sz+rib.height,220);
assert.equal(rib.radius-rib.width/2,b.radius);
assert(baseline.flags>0);
const all=screen(a,{...defaults,guard:false}).ranked;
assert(all[0].passed>=ranked[0].passed);
assert.equal(csv(all,defaults).trim().split("\r\n").length,148);
const narrow=screen(a,{...defaults,guard:false,depth:100,dw:2,dh:4,band:20}).ranked;
assert.equal(narrow.length,49);
assert(narrow.every(g=>g.total===45&&g.passed===45));
for(const g of a){
  const polygons=layout(g);
  const bytes=gds.write(polygons);
  assert.equal(bytes.dropped,0);
  assert.equal(bytes.polygons,2);
  let area=0;
  for(const {points} of polygons.polygons){
    points.forEach(([x,y],j)=>{
      const [u,v]=points[(j+1)%points.length];
      area+=(Math.round(x)*Math.round(v)-Math.round(y)*Math.round(u))/2;
    });
  }
  assert(Math.abs(area/(Math.PI*2*g.radius*g.width)-1)<0.001);
}
console.log("Passed",total,"samples, 147 layouts, reference, rankings and links.");
console.log("Default (filtered / unfiltered)",[ranked[0],all[0]].map(g=>[g.width,g.depth,g.passed,g.total,g.worst,g.flags]));
