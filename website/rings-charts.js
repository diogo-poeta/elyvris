// SVG uses numeric simulation data only. Coordinates in the plan are proportional.
// The cross section uses its own enlarged scale.
export function drawRing(svg, g) {
  const scale=68/5000, r=g.radius*scale, w=g.width*scale;
  const x=130+0.7071*r, y=85-0.7071*r;
  const half=g.width*.125, edge=130-half, side=192+g.depth*.25;
  svg.innerHTML=`
    <defs>
      <linearGradient id="rg-silicon" x1="0" x2="1" y1="0" y2="0.7">
        <stop stop-color="#dfd0ff"/><stop offset=".48" stop-color="#9071bc"/><stop offset="1" stop-color="#665492"/>
      </linearGradient>
      <pattern id="rg-plan-grid" width="13" height="13" patternUnits="userSpaceOnUse">
        <path d="M13 0H0V13" fill="none" stroke="var(--line)"/>
      </pattern>
    </defs>
    <rect x="14" y="2" width="232" height="167" fill="url(#rg-plan-grid)"/>
    <g transform="translate(130 85)" fill="none">
      <circle r="${r}" stroke="url(#rg-silicon)" stroke-width="${w}"/>
      <circle r="${r}" stroke="var(--beam)" stroke-width="1.25"/>
      <path d="M-104 0H104" stroke="var(--text-2)" stroke-dasharray="3 4"/>
      <circle r="2" fill="var(--text-2)"/>
    </g>
    <path d="M130 85 L${x} ${y} H243" stroke="var(--text-2)" fill="none"/>
    <text x="244" y="${y-6}" text-anchor="end">${(g.radius/1000).toFixed(3)} µm</text>
    <text x="130" y="109" text-anchor="middle" fill="var(--text-2)">m = 52</text>
    <text x="130" y="185" text-anchor="middle">${g.width} nm</text>
    <path d="M${edge} 179 v10 M${260-edge} 179 v10" stroke="var(--text-2)"/>
    <path d="M15 ${side} H${edge} V192 H${260-edge} V${side} H245 V247 H15Z" fill="var(--violet-soft)" stroke="var(--violet)"/>
    <path d="M24 192H${edge-3} M27 192V${side} M24 ${side}H31" stroke="var(--text-2)"/>
    <text x="30" y="${(192+side)/2+3}" font-size="10">${g.depth} nm</text>
    <text x="130" y="230" text-anchor="middle">Si · 220 nm</text>
    <text x="130" y="261" text-anchor="middle" fill="var(--text-2)">Oxide cladding</text>`;
}
const signed = n => (n>0?"+":"")+n;
export function drawMap(svg, read, g, s) {
  const left=64,top=10,size=210,nx=2*s.dw+1,ny=2*s.dh+1;
  const xstep=size/nx,ystep=size/ny;
  let cells='', axes='';
  for(let y=-s.dh;y<=s.dh;y++) for(let x=-s.dw;x<=s.dw;x++){
    const {pm}=g.point(x,y);
    const cx=left+(x+s.dw+.5)*xstep,cy=top+(s.dh-y+.5)*ystep;
    const t=Math.abs(pm)/Math.max(1,g.worst);
    const ends=pm<0?[86,168,250]:[255,120,88];
    const colour=[36,39,55].map((c,k)=>Math.round(c+(ends[k]-c)*t));
    cells+=`<rect x="${cx-xstep/2+.5}" y="${cy-ystep/2+.5}" width="${xstep-1}" height="${ystep-1}" rx="1.3" fill="rgb(${colour})"/>`;
    if(Math.abs(pm)<=Math.round(s.band*1000)) cells+=`<circle cx="${cx}" cy="${cy}" r="${Math.min(2.5,xstep*.12,ystep*.12)}" fill="#fff"/>`;
  }
  for(const k of [-1,0,1]){
    axes+=`<text x="${left+size/2+k*s.dw*xstep}" y="237" text-anchor="middle">${signed(k*s.dw)}</text>
      <text x="53" y="${top+size/2-k*s.dh*ystep+4}" text-anchor="end">${signed(k*s.dh)}</text>`;
  }
  svg.innerHTML=cells+axes+`<text x="169" y="258" text-anchor="middle">Width error (nm)</text>
    <text transform="translate(21 115) rotate(-90)" text-anchor="middle">Etch error (nm)</text>
    <rect id="rg-cell" width="${xstep-1}" height="${ystep-1}" stroke="white" fill="none" stroke-width="2"/>`;
  let x=0,y=0;
  function show(a,b){
    x=Math.min(s.dw,Math.max(-s.dw,a)); y=Math.min(s.dh,Math.max(-s.dh,b));
    const mark=svg.lastElementChild, p=g.point(x,y);
    mark.setAttribute('x',left+(s.dw+x)*xstep+.5);
    mark.setAttribute('y',top+(s.dh-y)*ystep+.5);
    const shift=(p.pm>0?'+':'')+(p.pm/1000).toFixed(3);
    const inside=Math.abs(p.pm)<=Math.round(s.band*1000);
    read.innerHTML=`Δw ${signed(x)} · Δh ${signed(y)} nm<br><b>${shift} nm</b> · ${inside?'In band':'Outside'}${p.flag?' · Flag':''}`;
  }
  function pointer(e){
    const ctm=svg.getScreenCTM();
    if(!ctm) return;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(ctm.inverse());
    if(p.x<left || p.x>=left+size || p.y<top || p.y>=top+size) return;
    const a=Math.floor((p.x-left)/xstep)-s.dw, b=s.dh-Math.floor((p.y-top)/ystep);
    if(a!==x||b!==y) show(a,b);
  }
  svg.onpointermove=pointer;
  svg.onpointerdown=pointer;
  svg.onkeydown=e=>{
    const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
    if(d){ e.preventDefault(); show(x+d[0],y+d[1]); }
  };
  show(0,0);
}
