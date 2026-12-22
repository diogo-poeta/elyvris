// node render.js scene fps outdir from to [every]
const {chromium}=require('playwright'),srv=require('./server'),fs=require('fs');
(async()=>{const[,,name,fps,out,from='-1',to='99',every='1',port='0']=process.argv;fs.mkdirSync(out,{recursive:true});
const s=await srv.start(+port);const url='http://localhost:'+s.address().port;
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>console.log(name,'ERR',e.message));p.on('console',m=>m.type()==='error'&&!/ERR_|Failed to load|frame-anc/.test(m.text())&&console.log(name,'LOG',m.text().slice(0,200)));
await p.addInitScript(()=>{try{localStorage.setItem('elyvris-studio-start-hidden','1')}catch{}});
await p.addInitScript({content:'if(location.pathname.startsWith("/site/")){'+fs.readFileSync(__dirname+'/clock.js','utf8')+'}'});
await p.goto(url+'/stage.html');const dur=await p.evaluate(([n,f])=>__init(n,f),[name,+fps]);
await p.mouse.move(960,1060);const N=Math.round((dur+.5)*fps);const t0=Date.now();let shot=0;
for(let i=0;i<=N;i++){const t=await p.evaluate(()=>__frame());if(t<+from-1e-6)continue;if(t>+to+1e-6)break;if(i%+every)continue;
 await p.screenshot({path:`${out}/${name}_${String(i).padStart(4,'0')}.jpg`,type:'jpeg',quality:96});shot++}
console.log(name,shot,'frames',((Date.now()-t0)/shot).toFixed(0)+'ms/frame',JSON.stringify(await p.evaluate(()=>__info())));await b.close();s.close()})()
