import * as THREE from 'three';
export {THREE};
export const W=1920,H=1080,FPS=24;
export const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,sm=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)},outC=x=>1-Math.pow(1-cl(x),3),outE=x=>x>=1?1:1-Math.pow(2,-9*x),inC=x=>cl(x)**3;
export const C={void:0x07090d,amber:new THREE.Color(1.0,.60,.17),violet:new THREE.Color(.42,.27,.86),ivory:new THREE.Color(.93,.88,.78),glass:new THREE.Color(.12,.30,.38),tan:new THREE.Color(.62,.33,.10)};
// smooth keyed values: non-uniform Catmull-Rom through [t, ...values]
export function track(keys){return t=>{const n=keys.length;if(t<=keys[0][0])return keys[0].slice(1);if(t>=keys[n-1][0])return keys[n-1].slice(1);let i=1;while(keys[i][0]<t)i++;const a=keys[i-1],b=keys[i],p=keys[i-2]||a,q=keys[i+1]||b,h=b[0]-a[0],u=(t-a[0])/h;
 return a.slice(1).map((_,k)=>{k++;const m0=p===a?0:(b[k]-p[k])/(b[0]-p[0])*h,m1=q===b?0:(q[k]-a[k])/(q[0]-a[0])*h,u2=u*u,u3=u2*u;return(2*u3-3*u2+1)*a[k]+(u3-2*u2+u)*m0+(-2*u3+3*u2)*b[k]+(u3-u2)*m1})}}
let sd=9;export const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;export const seed=s=>{sd=s};
const nz=(t,s)=>Math.sin(t*1.7+s)*.5+Math.sin(t*3.1+s*2.3)*.3+Math.sin(t*5.3+s*4.1)*.2;
export const canvas=document.getElementById('c');
export const R=new THREE.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
R.setPixelRatio(1);R.setSize(W,H,false);R.autoClear=false;R.outputColorSpace=THREE.LinearSRGBColorSpace;R.toneMapping=THREE.NoToneMapping;R.info.autoReset=true;
const rt=(w,h,o={})=>new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,...o});
const sceneRT=rt(W,H,{depthBuffer:true}),acc=rt(W,H,{type:THREE.FloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
const LV=6,down=[],up=[];for(let i=0,w=W,h=H;i<LV;i++){w>>=1;h>>=1;down.push(rt(w,h));up.push(rt(w,h))}
const qs=new THREE.Scene(),qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1),qm=new THREE.Mesh(new THREE.PlaneGeometry(2,2));qm.frustumCulled=false;qs.add(qm);
const VS='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass=(fs,u,o={})=>new THREE.ShaderMaterial({vertexShader:VS,fragmentShader:'varying vec2 v;'+fs,uniforms:Object.fromEntries(Object.entries(u).map(([k,x])=>[k,{value:x}])),depthTest:false,depthWrite:false,...o});
const mAdd=pass('uniform sampler2D a;uniform float w;void main(){vec3 c=min(texture2D(a,v).rgb,vec3(40.));gl_FragColor=vec4(c*w,1.);}',{a:null,w:1},{blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,transparent:true});
const mDown=pass(`uniform sampler2D a;uniform vec2 p;uniform float first;vec3 s(vec2 o){vec3 c=texture2D(a,v+o*p).rgb;if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.6,l);c/=1.+l*.04;}return c;}
void main(){vec3 c=s(vec2(0))*.125+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125+(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625+(s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125;gl_FragColor=vec4(c,1.);}`,{a:null,p:new THREE.Vector2(),first:0});
const mUp=pass(`uniform sampler2D a,b;uniform vec2 p;uniform float k;void main(){vec3 c=texture2D(a,v).rgb*4.;for(int i=0;i<4;i++){vec2 o=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1);c+=texture2D(a,v+o*p).rgb*2.;}c+=texture2D(a,v+p).rgb+texture2D(a,v-p).rgb+texture2D(a,v+vec2(p.x,-p.y)).rgb+texture2D(a,v+vec2(-p.x,p.y)).rgb;gl_FragColor=vec4(c/16.*k+texture2D(b,v).rgb,1.);}`,{a:null,b:null,p:new THREE.Vector2(),k:.9});
const mOut=pass(`uniform sampler2D a,b;uniform float ex,bl,fr,fade,flash,ca;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 agx(vec3 c){const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);c=m*c;c=clamp(log2(max(c,1e-10)),-12.47393,4.026069);c=(c+12.47393)/16.5;vec3 x2=c*c,x4=x2*x2;c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
 float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(1.32));l=dot(c,vec3(.2126,.7152,.0722));c=l+1.62*(c-l);
 const mat3 n=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return clamp(n*c,0.,1.);}
void main(){vec2 d=v-.5;float r2=dot(d*vec2(1.,.62),d*vec2(1.,.62));vec2 o=d*r2*ca;vec3 c=vec3(texture2D(a,v+o).r,texture2D(a,v).g,texture2D(a,v-o).b);vec3 g=texture2D(b,v).rgb;c=c+g*bl;c*=1.-.5*smoothstep(.06,.40,r2);c*=1.+flash*2.6;c+=flash*vec3(.55,.27,.07)*exp(-r2*7.);c=agx(c*ex);c*=fade;c+=(h(v*913.+fr)-.5)*.018*(.35+c.g);gl_FragColor=vec4(c,1.);}`,{a:null,b:null,ex:1,bl:.12,fr:0,fade:1,flash:0,ca:.02});
const draw=(m,t)=>{qm.material=m;R.setRenderTarget(t);R.render(qs,qc)};
export const cam=new THREE.PerspectiveCamera(35,W/H,.05,600);
const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r};
const _r=new THREE.Vector3(),_u=new THREE.Vector3(),_f=new THREE.Vector3(),_t=new THREE.Vector3(),_p=new THREE.Vector3();
export const G={coc:{value:0},focus:{value:10},time:{value:0},vh:{value:H}};
// k: {p:[x,y,z], l:[x,y,z], fov, focus, ap, roll, shake}
function setCam(k,t,s,N){cam.fov=k.fov||35;cam.up.set(0,1,0);_p.fromArray(k.p);_t.fromArray(k.l);const sh=k.shake||0;_p.x+=nz(t*9,1)*sh;_p.y+=nz(t*9,5)*sh;_p.z+=nz(t*9,9)*sh;
 const hb=.012*(k.hand??1)*_p.distanceTo(_t)*.12;_t.x+=nz(t*.8,2)*hb;_t.y+=nz(t*.8,7)*hb;
 cam.position.copy(_p);cam.lookAt(_t);if(k.roll)cam.rotateZ(k.roll);cam.updateMatrixWorld();cam.matrixWorld.extractBasis(_r,_u,_f);
 const fd=k.focus||_p.distanceTo(_t),a=Math.sqrt((s+.5)/N)*(k.ap||0),th=s*2.399963;const dx=Math.cos(th)*a,dy=Math.sin(th)*a;G.coc.value=k.ap||0;G.focus.value=fd;
 cam.position.addScaledVector(_r,dx).addScaledVector(_u,dy);cam.near=k.near||.05;cam.aspect=W/H;
 const jx=halton(s+1,2)-.5,jy=halton(s+1,3)-.5;cam.clearViewOffset();cam.updateProjectionMatrix();
 const e=cam.projectionMatrix.elements,top=Math.tan(cam.fov*Math.PI/360);e[8]+=2*jx/W-dx/(fd*top*W/H);e[9]+=2*jy/H-dy/(fd*top);   // sheared frustum: a true thin-lens blur about the focus plane
 cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();cam.updateMatrixWorld()}
export function renderFrame(shot,f,N,shutter=.5){let post;R.setRenderTarget(acc);R.setClearColor(0,1);R.clear();
 for(let s=0;s<N;s++){const t=(f+shutter*(((s*(N%5?5:3)+2)%N)+.5)/N)/FPS;G.time.value=t;const k=shot.update(t);post=k.post||{};setCam(k,t,s,N);R.setRenderTarget(sceneRT);R.setClearColor(shot.bg??C.void,1);R.clear();R.render(shot.scene,cam);mAdd.uniforms.a.value=sceneRT.texture;mAdd.uniforms.w.value=1/N;draw(mAdd,acc)}
 let src=acc.texture,w=W,h=H;for(let i=0;i<LV;i++){mDown.uniforms.a.value=src;mDown.uniforms.p.value.set(1/w,1/h);mDown.uniforms.first.value=i===0?1:0;draw(mDown,down[i]);src=down[i].texture;w>>=1;h>>=1}
 let b=down[LV-1];for(let i=LV-2;i>=0;i--){mUp.uniforms.a.value=b.texture;mUp.uniforms.b.value=down[i].texture;mUp.uniforms.p.value.set(1/b.width,1/b.height);mUp.uniforms.k.value=.95;draw(mUp,up[i]);b=up[i]}
 const u=mOut.uniforms;u.a.value=acc.texture;u.b.value=b.texture;u.ex.value=post.ex??1;u.bl.value=post.bl??.16;u.fr.value=(f*.618)%1;u.fade.value=post.fade??1;u.flash.value=post.flash??0;u.ca.value=post.ca??.007;draw(mOut,null)}
// studio lighting: soft boxes in a dark room
export function env(boxes){const s=new THREE.Scene();s.background=new THREE.Color(.012,.015,.022);for(const[x,y,z,w,h,c,i]of boxes){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i),side:2}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)}const g=new THREE.PMREMGenerator(R);const t=g.fromScene(s,.02).texture;return t}
export function text(str,{size=120,font='Pal',color='#ECE7DC',ls=0,weight=400}={}){const c=document.createElement('canvas'),x=c.getContext('2d');x.font=`${weight} ${size}px ${font}`;x.letterSpacing=ls+'px';const w=Math.ceil(x.measureText(str).width)+size*.4;c.width=w;c.height=Math.ceil(size*1.5);x.font=`${weight} ${size}px ${font}`;x.letterSpacing=ls+'px';x.fillStyle=color;x.textBaseline='middle';x.fillText(str,size*.2,c.height/2);const t=new THREE.CanvasTexture(c);t.anisotropy=8;t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(c.width/size,1.5),new THREE.MeshBasicMaterial({map:t,color:new THREE.Color(1.7,1.7,1.7),transparent:true,depthWrite:false,side:2}));m.userData.w=c.width/size;return m}
// a straight beam of light that always faces the camera
export function beam(color,width=.12){const g=new THREE.PlaneGeometry(1,1);const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:2,uniforms:{A:{value:new THREE.Vector3()},B:{value:new THREE.Vector3()},w:{value:width},c:{value:color},i:{value:1},head:{value:1},t:G.time},
 vertexShader:'uniform vec3 A,B;uniform float w;varying vec2 v;varying float L;void main(){v=uv;vec3 A1=(modelMatrix*vec4(A,1.)).xyz,B1=(modelMatrix*vec4(B,1.)).xyz;L=distance(A1,B1);vec3 p=mix(A1,B1,uv.x),d=normalize(B1-A1),e=normalize(cameraPosition-p),s=normalize(cross(d,e));gl_Position=projectionMatrix*viewMatrix*vec4(p+s*(uv.y-.5)*w*9.,1.);}',
 fragmentShader:'uniform vec3 c;uniform float i,head,t;varying vec2 v;varying float L;void main(){float y=(v.y-.5)*9.;float g=exp(-y*y*7.)*2.5+exp(-y*y*.55)*.16*max(0.,1.-abs(v.y-.5)*2.);float x=v.x/max(head,1e-4);float e=step(x,1.)*(1.+1.2*exp(-(1.-x)*L*head*.9)*step(head,.999));gl_FragColor=vec4(mix(c,vec3(1.,.86,.62),exp(-y*y*22.)*.38)*g*e*i,1.);}'});
 const q=new THREE.Mesh(g,m);q.frustumCulled=false;q.set=(a,b,i=1,head=1)=>{m.uniforms.A.value.copy(a);m.uniforms.B.value.copy(b);m.uniforms.i.value=i;m.uniforms.head.value=head;q.visible=i>.001&&head>.001};return q}
export function dust(n,box,{size=.03,color=new THREE.Color(.8,.75,.65),i=.5}={}){const p=new Float32Array(n*3),r=new Float32Array(n);for(let k=0;k<n;k++){for(let j=0;j<3;j++)p[k*3+j]=mix(box[j],box[j+3],rnd());r[k]=.4+rnd()**3*1.8}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('r',new THREE.BufferAttribute(r,1));
 const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{c:{value:color},i:{value:i},s:{value:size},...G},vertexShader:'attribute float r;uniform float s,coc,focus,vh,time;varying float a;void main(){vec3 q=position+.12*vec3(sin(time*.6+position.z*3.),cos(time*.5+position.x*2.),sin(time*.4+position.y*3.));vec4 p=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*p;float d=max(-p.z,.01);float b=s*r;float k=2.*coc*abs(d-focus)/focus;float z=sqrt(b*b+k*k*.4);gl_PointSize=clamp(z/d*vh*projectionMatrix[1][1]*.5,1.3,90.);a=b*b/(z*z)*smoothstep(.2,1.2,d);}',fragmentShader:'uniform vec3 c;uniform float i;varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*i*a*smoothstep(1.,.55,d),1.);}'});const q=new THREE.Points(g,m);q.frustumCulled=false;return q}
