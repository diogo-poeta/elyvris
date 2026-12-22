const http=require('http'),fs=require('fs'),path=require('path');
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.otf':'font/otf'};
exports.start=port=>new Promise(r=>{const s=http.createServer((q,a)=>{let u=decodeURIComponent(q.url.split(/[?#]/)[0]);
 const f=u.startsWith('/site/')?path.join(__dirname,'../../website',u.slice(5)):path.join(__dirname,u);
 fs.readFile(f,(e,d)=>{if(e){a.writeHead(404);a.end();return}a.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});a.end(d)})}).listen(port,()=>r(s))});
