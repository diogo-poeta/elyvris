import json,sys,subprocess,numpy as np
from PIL import Image
FPS=60;F=lambda s,i:f'fr/{s}_{i:04d}.jpg'
SC=[('open',0,5),('studio',5,15),('coat',15,25),('atlas',25,35),('end',35,40)]
C=json.load(open('captions.json'))
rg=lambda p:np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)/255
caps=[rg(f'cap/{i}.png') for i in range(len(C))]; tags={s:rg(f'cap/{n}.png') for s,n in(('studio','Studio'),('coat','Coatings'),('atlas','Atlas'))}
yy,xx=np.mgrid[0:1080,0:1920].astype(np.float32); diag=(xx+(yy-540)*.375)*.936
load=lambda s,t0,t:np.asarray(Image.open(F(s,int(round((t-t0+.25)*FPS))))).astype(np.float32)
def layer(n,t):
    s,t0,t1=SC[n]; im=load(s,t0,t).copy()
    if s in tags:
        im[920:922]=im[920:922]*0+np.array([32,36,42]); im[922:]=[10,13,18]
        a=tags[s]; im[922:1080]=im[922:1080]*(1-a[2:,:,3:])+a[2:,:,:3]*255*a[2:,:,3:]
    return im
sm=lambda x:x*x*(3-2*x)
a,b,step=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[4]) if len(sys.argv)>4 else 1
out=sys.argv[3]
enc=None if out.endswith('/') else subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','60','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-threads','1','-preset','medium','-crf',"17",'-g','120','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',out],stdin=subprocess.PIPE)
for n in range(a,b,step):
    t=n/FPS; cur=max(i for i,s in enumerate(SC) if s[1]<=t+1e-9); im=None
    for k in range(1,5):
        c=SC[k][1]
        if abs(t-c)<.25-1e-6:
            u=sm((t-c+.25)/.5); e=-230+u*(1920*.936+460)
            d=diag-e; m=np.clip(.5-d,0,1)[...,None]
            im=layer(k,t)*m+layer(k-1,t)*(1-m)
            g=np.exp(-(d/3.2)**2)[...,None]*1.0; h=(np.exp(-np.abs(d)/26)*.5+np.exp(-np.abs(d)/110)*.16)[...,None]
            im=im*(1-g)+np.array([255,226,166])*g+h*np.array([239,182,83])
    if im is None: im=layer(cur,t)
    for i,(p,q,_) in enumerate(C):
        o=min((t-p)/.14,(q-t)/.14,1)
        if o>0: A=caps[i]; al=A[...,3:]*o; im[920:1080]=im[920:1080]*(1-al)+A[...,:3]*255*al
    im*=min(1,(t+.12)/.3)*np.clip((40-t)/.5,0,1)
    im=np.clip(im+.5,0,255).astype(np.uint8)
    if enc: enc.stdin.write(im.tobytes())
    else: Image.fromarray(im).save(f'{out}{n:04d}.jpg',quality=92)
if enc: enc.stdin.close(); sys.exit(enc.wait())
