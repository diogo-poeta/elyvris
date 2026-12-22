const {chromium}=require('playwright'),fs=require('fs'),srv=require('./server');(async()=>{const s=await srv.start(0);const C=JSON.parse(fs.readFileSync('captions.json'));fs.mkdirSync('cap',{recursive:true});const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:160}});
await p.goto(`http://localhost:${s.address().port}/captions.json`);
const put=async(h,f)=>{await p.setContent(`<style>@font-face{font-family:Pal;src:url(http://localhost:${s.address().port}/pal.otf)}html,body{margin:0;background:transparent}div{position:absolute;inset:0;display:flex;align-items:center;white-space:nowrap}</style>${h}`);await p.evaluate(()=>document.fonts.load('20px Pal'));await p.screenshot({path:f,omitBackground:true})};
for(let i=0;i<C.length;i++)await put(`<div style="justify-content:center;font:500 46px Inter;color:#ECE7DC;letter-spacing:-.005em">${C[i][2]}</div>`,`cap/${i}.png`);
for(const n of['Studio','Coatings','Atlas'])await put(`<div style="left:64px;font:44px Pal;color:#EFB653">${n}</div>`,`cap/${n}.png`);
const T=(x,c)=>new Date(x*1000).toISOString().slice(11,23).replace('.',c);
fs.writeFileSync('elyvris-teaser.en.srt',C.map((c,i)=>`${i+1}\n${T(c[0],',')} --> ${T(c[1],',')}\n${c[2]}\n`).join('\n'));await b.close();s.close()})()
