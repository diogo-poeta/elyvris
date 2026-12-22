// Virtual clock, installed in every document before its own scripts.
(()=>{let now=1000,id=1;const raf=new Map(),tm=new Map();const D=Date,base=D.now();
const realNow=performance.now.bind(performance);let mark=realNow();performance.now=()=>window.__real?now+realNow()-mark:now;Date.now=()=>Math.round(base+now);
window.requestAnimationFrame=f=>{raf.set(++id,f);return id};window.cancelAnimationFrame=i=>raf.delete(i);
window.setTimeout=(f,ms=0,...a)=>{tm.set(++id,{f,t:now+ms,a});return id};window.clearTimeout=window.clearInterval=i=>tm.delete(i);
window.setInterval=(f,ms,...a)=>{tm.set(++id,{f,t:now+ms,a,every:Math.max(1,ms)});return id};
Object.defineProperty(window,'devicePixelRatio',{get:()=>window.__dpr||2});
const sp=Element.prototype.setPointerCapture;Element.prototype.setPointerCapture=function(p){try{sp.call(this,p)}catch{}};
let lastT=0;
window.__tick=dt=>{now+=dt;mark=realNow();for(const[i,t]of[...tm])if(t.t<=now&&tm.has(i)){if(t.every)t.t+=t.every;else tm.delete(i);try{typeof t.f==='function'&&t.f(...t.a)}catch(e){console.error(e)}}
 const q=[...raf.values()];raf.clear();for(const f of q)try{f(now)}catch(e){console.error(e)}
 for(const a of document.getAnimations()){try{if(a.playState==='running'||a.playState==='paused'){if(!a.__m){a.__m=1;a.pause();if(a.currentTime==null)a.currentTime=0}
  if(a.timeline&&a.timeline.constructor.name!=='DocumentTimeline'){a.play();continue}
  const end=a.effect.getComputedTiming().endTime,n=a.currentTime+dt;if(n>=end)a.finish();else a.currentTime=n}}catch{}}};
})();
