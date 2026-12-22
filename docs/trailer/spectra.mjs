import {sphere} from '../../website/atlas-mie.js'; import fs from 'fs'; fs.mkdirSync('data',{recursive:true}); import {createRequire} from 'module'; const require=createRequire(import.meta.url);
const d=JSON.parse(fs.readFileSync('../../website/atlas-data/Si_Green2008__air.json'));
const L0=360,LS=1.5,NL=561,R0=20,RS=.5,NR=361,h=new Float32Array(NL*NR),c=new Uint8Array(NL*NR);let mx=0;
for(let j=0;j<NR;j++)for(let i=0;i<NL;i++){const l=L0+i*LS,k=Math.floor(l-300),u=l-300-k,I=a=>a[k]*(1-u)+(a[k+1]??a[k])*u,q=sphere(l,R0+j*RS,[I(d.n),I(d.k)],1);h[j*NL+i]=q.Q_sca;mx=Math.max(mx,q.Q_sca);
 const ch=[q.Q_sca_a[0],q.Q_sca_b[0],q.Q_sca_a[1],q.Q_sca_b[1],q.Q_sca_a[2]||0,q.Q_sca_b[2]||0,[...q.Q_sca_a.slice(3),...q.Q_sca_b.slice(3)].reduce((a,b)=>a+b,0)];c[j*NL+i]=ch.indexOf(Math.max(...ch))}
fs.writeFileSync('data/terrain.f32',Buffer.from(h.buffer));fs.writeFileSync('data/terrain.u8',Buffer.from(c.buffer));console.log('maxQ',mx,'Si n,k @642',d.n[342],d.k[342]);
fs.writeFileSync('data/si.json',JSON.stringify([d.n[342],d.k[342]]));
const E=require('../../website/coating-engine.js'),lib=E.library(JSON.parse(fs.readFileSync('../../website/coating-materials.json')));
const all=[['SiO2',90.3],['TiO2',145.5],['SiO2',25.5],['TiO2',38.5],['SiO2',46.9],['TiO2',16.4]];
for(let n=0;n<=6;n++){const s=E.spectrum({layers:all.slice(6-n).map(([m,t])=>({material:lib[m],thickness:t})),substrate:lib.NBK7},{from:420,to:680,step:2,angle:0,pol:'avg'});for(const angle of [20,25])console.log(n,angle,(100*E.spectrum({layers:all.slice(6-n).map(([m,t])=>({material:lib[m],thickness:t})),substrate:lib.NBK7},{from:420,to:680,step:2,angle,pol:'avg'}).reduce((a,p)=>a+p.R,0)/131).toFixed(3));console.log(n,(100*s.reduce((a,p)=>a+p.R,0)/s.length).toFixed(3)+'%')}
