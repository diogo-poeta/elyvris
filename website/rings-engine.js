// Passive silicon rib rings. Each target has its own precomputed GPU sweep.
// RNG1, uint32 target, 147 float64 radii (nm), signed int16 detuning (pm),
// then one lateral cutoff bit per sample (MSB first). Numbers are little endian.
export const defaults = Object.freeze({ target:1550, band:3, dw:5, dh:5, depth:0, guard:true, pick:-1, vector:false });
export const reference = 49 + 18; // 450 nm rib, 120 nm etch
const count = 147, samples = 441, offsets = 8 + count*8, bits = offsets + count*samples*2;
export function parseTile(buffer, target) {
  const view = new DataView(buffer);
  if (buffer.byteLength !== bits + Math.ceil(count*samples/8) ||
      view.getUint32(0) !== 0x524e4731 || view.getUint32(4,true) !== target) {
    throw Error("Wrong or incomplete ring data.");
  }
  return Array.from({length:count}, (_, id) => {
    const radius = view.getFloat64(8+8*id,true);
    if (!(radius > 3500 && radius < 7000)) throw Error("Invalid ring radius.");
    function point(dw,dh) {
      const k = samples*id + 220 + 21*dh + dw;
      return {dw, dh, pm:view.getInt16(offsets+2*k,true),
        flag:Boolean(view.getUint8(bits+(k>>3)) & (128 >> (k&7)))};
    }
    if (point(0,0).pm !== 0) throw Error("Mismatched nominal geometry.");
    return {id, width:360+5*(id%49), depth:100+20*Math.floor(id/49), radius, point};
  });
}
export function readSettings(hash) {
  if (hash === "#rings") return {...defaults};
  const a = hash.slice("#d=rings1.".length).split("_").map(Number);
  const [target,pm,dw,dh,depth,guard,pick,model=0] = a;
  if (!hash.startsWith("#d=rings1.") || ![7,8].includes(a.length) || !a.every(Number.isInteger) ||
      ![0,1].includes(model) || (model && (target!==1550||dw>5||dh>5||depth===140)) ||
      target<1530 || target>1570 || pm<100 || pm>20000 || pm%100 ||
      dw<1 || dw>10 || dh<1 || dh>10 || ![0,100,120,140].includes(depth) ||
      ![0,1].includes(guard) || pick < -1 || pick>=count) return null;
  return {target,band:pm/1000,dw,dh,depth,guard:Boolean(guard),pick,vector:Boolean(model)};
}
export function designHash(s) {
  return "#d=rings1."+[s.target,Math.round(s.band*1000),s.dw,s.dh,s.depth,+s.guard,s.pick,+s.vector].join("_");
}
// Compare the same set of process samples. Retain the approximate mode screen
// in both views: only the resonance calculation changes, not the exclusion rule.
export function vectorTile(tile,control) {
  return control.map(row=>{
    const g=tile.find(v=>v.width===row.width && v.depth===row.depth);
    if(!g||row.shifts.length!==121||row.shifts[60]!==0) throw Error("Invalid vector data.");
    return {...g,radius:row.radius,check:row,point(dw,dh){
      return {...g.point(dw,dh),pm:row.shifts[60+11*dh+dw]};
    }};
  });
}
export function screen(tile,s) {
  const limit = Math.round(s.band*1000);
  const rows = tile.map(g=>{
    let passed=0, flags=0, worst=0, low=0, high=0, total=0;
    for(let y=-s.dh;y<=s.dh;y++) for(let x=-s.dw;x<=s.dw;x++){
      const {pm,flag}=g.point(x,y);
      passed+=Number(Math.abs(pm)<=limit);
      flags+=Number(flag);
      total++;
      low=Math.min(low,pm);
      high=Math.max(high,pm);
      worst=Math.max(worst,Math.abs(pm));
    }
    return {...g,passed,flags,worst,low,high,total};
  });
  const ranked=rows.filter(g=>(!s.depth||g.depth===s.depth) && (!s.guard||!g.flags))
    .sort((a,b)=>b.passed-a.passed || a.worst-b.worst || a.flags-b.flags || a.id-b.id);
  return {ranked, baseline:rows.find(g=>g.id===reference),rows};
}
// Two half-annuli avoid self-intersecting polygons. Coordinates are nm, as in Studio.
export function layout(g) {
  const arc=(start,r,reverse)=>Array.from({length:257},(_,j)=>{
    const a=start+Math.PI*(reverse?256-j:j)/256;
    return [r*Math.cos(a),r*Math.sin(a)];
  });
  return {polygons:[0,Math.PI].map(a=>({layer:1,datatype:0,
    points:[...arc(a,g.radius+g.width/2,false),...arc(a,g.radius-g.width/2,true)]}))};
}
// Studio uses the outer radius. The rib occupies only the silicon above the slab.
export function studioProject(g,s) {
  const slab=220-g.depth, outer=g.radius+g.width/2;
  const span=Math.ceil((outer+1500)*2);
  return {
    format:"elyvris-studio-project",version:1,saved:new Date().toISOString(),
    about:(s.vector?"VEC1":"RNG1")+" passive ring. Geometry in nm. Set oxide as the exterior and replace the ring hole air with oxide. No bus.",
    settings:{wavelength_nm:s.target,meep_unit_um:1,display_unit:"nm",language:"meep"},
    selected:1,shapes:[
      {type:"box",material:"si",label:"Residual silicon slab",x:0,y:0,z:slab/2,sx:span,sy:span,sz:slab},
      {type:"ring",material:"si",label:"Silicon rib",x:0,y:0,z:slab+g.depth/2,radius:outer,width:g.width,height:g.depth}
    ],
    code:null,keptCode:null,diagnostics:null
  };
}
export function sampleCsv(g,s){
  const lines=["model,target_nm,width_nm,etch_nm,radius_nm,width_error_nm,etch_error_nm,shift_pm,band_half_nm,in_band,mode_flag"];
  for(let y=-s.dh;y<=s.dh;y++) for(let x=-s.dw;x<=s.dw;x++){
    const p=g.point(x,y);
    lines.push([s.vector?"VEC1":"RNG1",s.target,g.width,g.depth,g.radius.toFixed(6),x,y,p.pm,s.band,
      Number(Math.abs(p.pm)<=Math.round(s.band*1000)),Number(p.flag)].join(","));
  }
  return lines.join("\r\n")+"\r\n";
}
export function csv(rows,s) {
  const lines=["model,target_nm,order,si_nm,width_nm,etch_nm,radius_nm,width_bound_nm,etch_bound_nm,band_half_nm,exclude_flagged,in_band,cases,mode_flags,min_shift_pm,max_shift_pm,worst_abs_pm"];
  for (const g of rows) lines.push([s.vector?"VEC1":"RNG1",s.target,52,220,g.width,g.depth,g.radius.toFixed(6),s.dw,s.dh,
    s.band,+s.guard,g.passed,g.total,g.flags,g.low,g.high,g.worst].join(","));
  return lines.join("\r\n")+"\r\n";
}
