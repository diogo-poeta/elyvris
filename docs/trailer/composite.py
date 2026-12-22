# python3 comp.py a b out.mp4   (frames a..b-1, burned-in captions)
import json,sys,subprocess,numpy as np
from PIL import Image
C=json.load(open('captions.json')); caps=[np.asarray(Image.open(f'cap/{i}.png').convert('RGBA')).astype(np.float32)/255 for i in range(len(C))]
yy=np.arange(260)[:,None,None]; shade=1-.42*np.exp(-((yy-130)/85.)**2); Y0=1080-245
a,b,out=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','24','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','slow','-crf','16','-g','48','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',out],stdin=subprocess.PIPE)
for n in range(a,b):
    t=n/24; im=np.asarray(Image.open(f'fr/{n:04d}.jpg')).astype(np.float32).copy()
    for i,(p,q,_) in enumerate(C):
        o=min((t-p)/.18,(q-t)/.18,1)
        if o>0:
            o=o*o*(3-2*o); A=caps[i]; h=min(260,1080-Y0); A=A[:h]; al=A[...,3:]*o; r=im[Y0:Y0+h]; r=r*(1-(1-shade[:h])*o); im[Y0:Y0+h]=r*(1-al)+A[...,:3]*255*al
    enc.stdin.write(np.clip(im+.5,0,255).astype(np.uint8).tobytes())
enc.stdin.close(); sys.exit(enc.wait())
