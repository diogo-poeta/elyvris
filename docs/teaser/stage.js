const W=1500,H=719,Z0=1.28,VW=1920,VH=920;
const app=document.getElementById('app'),cam=document.getElementById('cam'),cur=document.getElementById('cur'),ring=document.getElementById('ring');
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2, out=x=>1-Math.pow(1-x,3), smooth=x=>x*x*(3-2*x);
const lerp=(a,b,t)=>a+(b-a)*t;
let doc,win,C={x:W/2,y:H/2,z:Z0};
const $=s=>doc.querySelector(s);
const rect=(s,fx=.5,fy=.5)=>{const e=typeof s==='string'?$(s):s,r=e.getBoundingClientRect();return[r.left+r.width*fx,r.top+r.height*fy]};
// camera: list of {t,x,y,z}; eased between keys. x,y = app px at view centre
function camAt(keys,t){let i=keys.findIndex(k=>k.t>t);if(i===0)return keys[0];if(i<0)return keys.at(-1);const a=keys[i-1],b=keys[i],e=(b.e||ease)(clamp((t-a.t)/(b.t-a.t)));
 const z=Math.exp(lerp(Math.log(a.z),Math.log(b.z),e));return{x:lerp(a.x,b.x,e),y:lerp(a.y,b.y,e),z}}
function setCam(c){const z=Math.max(c.z,Z0),hw=VW/2/z,hh=VH/2/z;C={z,x:clamp(c.x,hw,W-hw),y:clamp(c.y,hh,H-hh)};cam.style.transform=`translate(${VW/2-C.x*z}px,${VH/2-C.y*z}px) scale(${z})`}
const toView=p=>[(p[0]-C.x)*C.z+VW/2,(p[1]-C.y)*C.z+VH/2];
// pointer: keys {t,p:()=>[x,y]|[x,y]}
let P=null;
function ptrAt(keys,t){const g=k=>typeof k.p==='function'?k.p():k.p;let i=keys.findIndex(k=>k.t>t);if(i===0)return g(keys[0]);if(i<0)return g(keys.at(-1));const a=keys[i-1],b=keys[i],e=(b.e||ease)(clamp((t-a.t)/(b.t-a.t))),u=g(a),v=g(b);
 const arc=(b.arc??0.06)*Math.sin(Math.PI*e);return[lerp(u[0],v[0],e)-(v[1]-u[1])*arc,lerp(u[1],v[1],e)+(v[0]-u[0])*arc]}
const ev=(el,type,p,b=0)=>el.dispatchEvent(new win.PointerEvent(type,{bubbles:true,cancelable:true,clientX:p[0],clientY:p[1],pointerId:7,pointerType:'mouse',button:type==='pointermove'?-1:0,buttons:b,isPrimary:true}));
const setVal=(el,v,...types)=>{el.value=v;for(const t of types)el.dispatchEvent(new win.Event(t,{bubbles:true}))};
const css=s=>{const e=doc.createElement('style');e.textContent=s;doc.head.append(e)};
const real=ms=>new Promise(r=>{const c=new MessageChannel(),t0=Date_real();c.port1.onmessage=()=>Date_real()-t0>=ms?r():c.port2.postMessage(0);c.port2.postMessage(0)});
const Date_real=()=>document.timeline.currentTime??0;
const SC={};
const BASE_CSS=`@font-face{font-family:Pal;src:url(/pal.otf);font-weight:400 700}:root{--display:Pal,serif!important}.skip{display:none!important}#status.status{display:none!important}#view3d,#goal{outline:none!important}`;
const CODE=(n,step)=>`import meep as mp

n = ${n}          # pillars each side of centre
step = ${String(step).padEnd(7)}# radius gradient (um)
r = 0.12       # radius at the centre (um)
pitch = 0.45   # distance between pillars (um)
h = 0.6        # pillar height (um)

TiO2 = mp.Medium(index=2.389)  # n at 633 nm
SiO2 = mp.Medium(index=1.457)  # n at 633 nm

geometry = [mp.Block(size=mp.Vector3(3.3, 3.3, 0.3),
                     center=mp.Vector3(0, 0, -0.15), material=SiO2)]

for i in range(-n, n + 1):
    for j in range(-n, n + 1):
        geometry.append(mp.Cylinder(radius=r + step * i, height=h,
            center=mp.Vector3(i * pitch, j * pitch, h / 2), material=TiO2))
`;
const until=async f=>{const t=Date_real();while(!f()){await real(15);win.__tick(0);if(Date_real()-t>20000)throw Error('timeout')}};
const click=(s)=>{const e=typeof s==='string'?$(s):s;e.click();e.blur&&e.tagName==='BUTTON'&&e.blur()};
let canvasDrag=null;
SC.studio={url:'/site/studio.html',dur:10,
 async setup(){$('#start-card').hidden=true;$('#tab-meep').click();$('#edit-shapes').click();click($('#shape-list li:last-child button')||$('#shape-list li:last-child'))},
 cam:[{t:-.3,x:960,y:432,z:2.05},{t:1.9,x:948,y:430,z:1.8,e:smooth},{t:2.7,x:750,y:420,z:1.5},{t:4.2,x:742,y:425,z:1.6,e:smooth},{t:5.3,x:700,y:440,z:1.72},{t:7.2,x:728,y:440,z:1.66,e:smooth},{t:7.9,x:750,y:420,z:1.52},{t:10.3,x:742,y:415,z:1.62,e:smooth}],
 ptr:()=>[{t:-.3,p:[1105,505]},{t:.25,p:[1105,505]},{t:1.95,p:[868,517],e:smooth,arc:.03},{t:2.44,p:rect('#edit-code',.5,.6)},{t:2.6,p:rect('#edit-code',.5,.6)},{t:3.1,p:[560,430]},{t:4.6,p:[560,430]},{t:5.15,p:()=>codePt(2,5)},{t:5.7,p:()=>codePt(2,5)},{t:6.05,p:()=>codePt(3,8)},{t:6.3,p:()=>codePt(3,8)},{t:6.62,p:[1165,470]},{t:7.22,p:[1045,482],e:smooth},{t:7.46,p:()=>rect('#tab-gds')},{t:7.7,p:()=>rect('#tab-gds')},{t:8.08,p:()=>rect('[data-view=top]')},{t:8.35,p:()=>rect('[data-view=top]')},{t:9.1,p:()=>rect('#gds-download')},{t:10.3,p:()=>rect('#gds-download')}],
 drags:[[.3,1.98],[6.63,7.22]],dragEl:'#view3d',
 acts:[[2.5,()=>click('#edit-code'),'click'],
  [2.875,()=>{const a=$('#code-area');a.focus();a.select()}],
  [2.875+.04,()=>{const a=$('#code-area');setVal(a,CODE(1,'0.0'),'input');a.setSelectionRange(0,0);a.scrollTop=0;$('[data-view="3d"]').click();$('#view3d').dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true}))},'paste'],
  [5.2,()=>sel(2,4,1),'click'],[5.375,()=>{edit(CODE(2,'0.0'),2,5)},'key'],[5.6875,()=>{sel(2,4,1);edit(CODE(3,'0.0'),2,5)},'key'],
  [6.06,()=>sel(3,7,3),'click'],[6.0+.25,()=>edit(CODE(3,'0.015'),3,12),'key'],
  [7.5,()=>click('#tab-gds'),'click'],[8.125,()=>click('[data-view=top]'),'click']]};
const codePt=(l,c)=>{const a=$('#code-area'),r=a.getBoundingClientRect(),s=win.getComputedStyle(a),lh=parseFloat(s.lineHeight)||20;return[r.left+parseFloat(s.paddingLeft)+(c+.5)*parseFloat(s.fontSize)*.6,r.top+parseFloat(s.paddingTop)+(l+.6)*lh-a.scrollTop]};
const off=(l,c)=>$('#code-area').value.split('\n').slice(0,l).reduce((s,x)=>s+x.length+1,0)+c;
const sel=(l,c,n)=>{const a=$('#code-area');a.focus();a.setSelectionRange(off(l,c),off(l,c)+n);a.scrollTop=0};
const edit=(v,l,c)=>{const a=$('#code-area');setVal(a,v,'input');a.setSelectionRange(off(l,c),off(l,c));a.scrollTop=0};

SC.coat={url:'/site/coating.html#d='+encodeURIComponent(JSON.stringify({g:'ar',f:420,t:680,a:0,p:'avg',s:'NBK7',m:['SiO2','TiO2'],c:6,l:[['SiO2',0]]})),dur:10,
 async setup(){$('#spread').value='3'},
 rate:t=>t>2.5&&t<3.8?.36:1,
 cam:[{t:-.3,x:750,y:420,z:1.5},{t:2.5,x:750,y:425,z:1.58,e:smooth},{t:4.0,x:875,y:435,z:1.68},{t:4.35,x:878,y:435,z:1.69},{t:5.0,x:750,y:410,z:1.52},{t:5.7,x:750,y:415,z:1.55,e:smooth},{t:6.9,x:850,y:470,z:1.85},{t:7.5,x:750,y:415,z:1.52},{t:7.9,x:750,y:420,z:1.53},{t:10.3,x:960,y:450,z:1.86,e:smooth}],
 ptr:()=>[{t:-.3,p:[700,520]},{t:1.5,p:[700,520]},{t:2.4,p:()=>rect('#design')},{t:2.75,p:()=>rect('#design')},{t:3.5,p:()=>rect('#chart',.3,.62)},{t:4.35,p:()=>rect('#chart',.62,.62),e:smooth},{t:4.95,p:()=>rect('#edit-tolerance')},{t:5.1,p:()=>rect('#edit-tolerance')},{t:5.58,p:()=>rect('#tolerance')},{t:5.8,p:()=>rect('#tolerance')},{t:6.6,p:()=>[430,560]},{t:7.0,p:()=>[430,560]},{t:7.46,p:()=>rect('#edit-fabrication')},{t:7.7,p:()=>rect('#edit-fabrication')},{t:8.6,p:()=>rect('#fab-list li:nth-child(2)',.55,.5)},{t:10.3,p:()=>rect('#fab-list li:nth-child(3)',.6,.5),e:smooth}],
 hover:'#chart',hoverT:[[3.3,4.4]],
 acts:[[2.5,async()=>{click('#design');await until(()=>/Done/.test($('#status').textContent))},'click'],
  [5,()=>click('#edit-tolerance'),'click'],
  [5.625,async()=>{click('#tolerance');await until(()=>/median/.test($('#tol-result').textContent))},'click'],
  [7.5,()=>click('#edit-fabrication'),'click'],
  [8.6,()=>$('#fab-list li:nth-child(2)').dispatchEvent(new win.PointerEvent('pointerenter'))],
  ]};
const setR=r=>{const e=$('#radius');if(+e.value!==r){setVal(e,r,'input')}};
const thumb=()=>{const e=$('#radius'),r=e.getBoundingClientRect();return[r.left+8+(r.width-16)*(e.value-5)/295,r.top+r.height/2+3]};
SC.atlas={url:'/site/atlas.html#d='+encodeURIComponent(JSON.stringify({p:'Si_Green2008',m:'air',r:75})),dur:10,
 async setup(){await until(()=>/nm/.test($('#st-peak').textContent))},
 rate:t=>t>5&&t<6.4?.55:t>7.5?1.25:1,hide:7.49,
 cam:[{t:-.3,x:750,y:430,z:1.5},{t:2.5,x:745,y:440,z:1.58,e:smooth},{t:3.6,x:820,y:400,z:2.0},{t:4.3,x:825,y:400,z:2.02,e:smooth},{t:5.0,x:750,y:425,z:1.52},{t:5.4,x:750,y:425,z:1.52},{t:7.49,x:890,y:440,z:1.75,e:smooth},{t:7.5,x:750,y:360,z:1.62},{t:10.3,x:750,y:345,z:1.78,e:smooth}],
 ptr:()=>[{t:-.3,p:[470,600]},{t:.7,p:thumb},{t:2.6,p:thumb},{t:3.4,p:()=>[specX(643),rect('#spectrum',.5,.3)[1]]},{t:4.3,p:()=>[specX(643),rect('#spectrum',.5,.32)[1]],e:smooth},{t:4.94,p:()=>rect('#chart-map')},{t:5.2,p:()=>rect('#chart-map')},{t:6.0,p:()=>mapPt(500,59)},{t:7.45,p:()=>mapPt(1000,134),e:smooth,arc:0},{t:10.3,p:()=>mapPt(1000,134)}],
 hover:t=>t<5?'#spectrum':'#map',hoverT:[[3.2,4.4],[5.9,7.45]],
 step(t){if(t>=1.2&&t<=2.55)setR(75+Math.round(5*clamp((t-1.25)/1.2)))},
 acts:[[1.25,()=>{},'grab'],[5,()=>click('#chart-map'),'click'],
  [7.5,()=>{win.__real=true;const b=[...doc.querySelectorAll('button')].find(b=>/Method/.test(b.textContent));b.click();$('#validation').open=true;doc.activeElement.blur();let p=$('#validation');while(p&&p.scrollHeight<=p.clientHeight+4)p=p.parentElement;for(const e of $('#method').querySelectorAll('*'))if(e.contains($('#validation'))&&e.scrollHeight>e.clientHeight+20){e.scrollTop+=$('#validation').getBoundingClientRect().top-e.getBoundingClientRect().top-4}const m=$('#method');if(m.scrollHeight>m.clientHeight+20)m.scrollTop+=$('#validation').getBoundingClientRect().top-m.getBoundingClientRect().top-70}]]};
let mapM=null;const mapPt=(wl,r)=>{if(!mapM){const probe=(fx,fy)=>{ev($('#map'),'pointermove',rect('#map',fx,fy));const m=$('#map-readout').textContent.match(/([\d.]+) nm · r ([\d.]+)/);return[+m[1],+m[2]]};const a=probe(.25,.7),b=probe(.8,.3);mapM=[a,b];ev($('#map'),'pointerleave',[0,0])}
 const[a,b]=mapM;return rect('#map',.25+.55*(wl-a[0])/(b[0]-a[0]),.7-.4*(r-a[1])/(b[1]-a[1]))};
const specX=nm=>{const r=$('#spectrum').getBoundingClientRect();return r.left+r.width*(.0705+.917*(nm-300)/900)};

let scene,T0=-.25,FPS,i=0,done=0,dragging=false,hovering=false,clicks=[];
window.__init=async(name,fps)=>{scene=SC[name];FPS=fps;app.src=scene.url;await new Promise(r=>app.onload=r);win=app.contentWindow;doc=app.contentDocument;
 // the page boots against the virtual clock
 for(let k=0;k<60;k++){await real(16);win.__tick(1000/30)}
 css(BASE_CSS);await doc.fonts.load('20px Pal');await scene.setup();for(let k=0;k<90;k++){await real(8);win.__tick(1000/30)}
 return scene.dur};
window.__info=()=>({peak:$('#st-peak')?.textContent,fig:$('#figures')?.textContent.slice(0,40),code:$('#code-status')?.textContent,valid:$('#valid-tag')?.textContent});
window.__frame=async()=>{const t=T0+i/FPS;
 setCam(camAt(scene.cam,t));const pk=scene._p||(scene._p=scene.ptr());P=ptrAt(pk,t);
 for(;done<scene.acts.length&&scene.acts[done][0]<=t+1e-6;done++){const a=scene.acts[done];if(a[2]==='click')clicks.push(a[0]);await a[1]()}
 scene.step&&scene.step(t);
 if(scene.drags){const on=scene.drags.some(d=>t>=d[0]&&t<=d[1]),el=$(scene.dragEl);if(on&&!dragging)ev(el,'pointerdown',P,1);if(on)ev(el,'pointermove',P,1);if(!on&&dragging)ev(el,'pointerup',P,0);dragging=on}
 if(scene.hover){const on=scene.hoverT.some(d=>t>=d[0]&&t<=d[1]),el=$(typeof scene.hover==='function'?scene.hover(t):scene.hover);if(on)ev(el,'pointermove',P,0);if(!on&&hovering)ev(el,'pointerleave',P,0);hovering=on}
 win.__tick(1000/FPS*(scene.rate?scene.rate(t):1));
 P=ptrAt(pk,t);const v=toView(P);
 let press=0;for(const c of clicks){const d=t-c;press=Math.max(press,1-clamp(Math.abs(d)/.14));if(d>=0&&d<.5){const k=out(d/.5);ring.style.opacity=(1-k)*.9;ring.style.transform=`translate(${v[0]}px,${v[1]}px) scale(${.25+k*.95})`}else if(c===clicks.at(-1))ring.style.opacity=0}
 cur.style.opacity=scene.hide&&t>=scene.hide?0:clamp((t+.1)/.3);cur.style.transform=`translate(${v[0]}px,${v[1]}px) scale(${1-.16*(dragging?1:press)})`;
 i++;return t};
