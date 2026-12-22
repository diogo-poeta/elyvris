import numpy as np, wave
SR=48000; D=60.0; N=int(SR*D); B=.625; BAR=2.5; rng=np.random.default_rng(4)
dry=np.zeros((N+SR*6,2)); wet=np.zeros_like(dry); duck=np.zeros_like(dry)  # duck: sidechained bus
f=lambda m:440*2**((m-69)/12)
def put(bus,t,x,g=1,pan=0):
    i=int(round(t*SR)); 
    if i<0: x=x[-i:]; i=0
    x=x[:max(0,len(bus)-i)]
    l,r=np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)
    bus[i:i+len(x),0]+=x*g*l*1.414; bus[i:i+len(x),1]+=x*g*r*1.414
def tt(d): return np.arange(int(d*SR))/SR
def bp(x,lo,hi):
    X=np.fft.rfft(x); q=np.fft.rfftfreq(len(x),1/SR); X*=1/np.sqrt(1+(lo/np.maximum(q,1))**4)/np.sqrt(1+(q/hi)**4); return np.fft.irfft(X,len(x))
def pluck(m,d=.7,br=1.0):
    t=tt(d); x=0
    for k in range(1,9): x=x+np.sin(2*np.pi*f(m)*k*t+k*.3)*np.exp(-t*(4+3.2*k/br))/k**1.25
    return x*np.minimum(1,t/.003)*np.minimum(1,(d-t)/.05)
def bell(m,d=2.5):
    t=tt(d); x=0
    for r,a,de in((1,1,1.6),(2.0,.5,2.4),(2.76,.28,3.6),(5.4,.12,6)): x=x+a*np.sin(2*np.pi*f(m)*r*t)*np.exp(-t*de)
    return x*np.minimum(1,t/.004)*np.minimum(1,(d-t)/.1)
def pad(notes,d,cut=1500,a=.5,r=.8):
    t=tt(d+r); L=np.zeros(len(t)); R=np.zeros(len(t))
    for m in notes:
        for dt,ch in((-.07,0),(.07,1),(.0,2)):
            p=rng.random(); ph=2*np.pi*(f(m+dt)*t+p); s=sum(np.sin(ph*k)/k for k in range(1,9))
            if ch!=1:L+=s*(1 if ch==0 else .6)
            if ch!=0:R+=s*(1 if ch==1 else .6)
    e=np.minimum(1,t/a)*np.clip((d+r-t)/r,0,1)**1.5
    return np.stack([bp(L,120,cut)*e,bp(R,120,cut)*e],1)/len(notes)
def putst(bus,t,x,g):
    i=int(t*SR); x=x[:len(bus)-i]; bus[i:i+len(x)]+=x*g
def kick():
    t=tt(.42); return np.sin(2*np.pi*(46*t+ (118-46)/28*(1-np.exp(-28*t))))*np.exp(-t*8)*np.minimum(1,t/.0015)+.12*bp(rng.standard_normal(len(t)),1500,6000)*np.exp(-t*220)
def hat(d=.06,o=70):
    t=tt(d); return bp(rng.standard_normal(len(t)),7000,15000)*np.exp(-t*o)
def clap():
    t=tt(.22); n=bp(rng.standard_normal(len(t)),900,5200); e=np.exp(-t*24)+.6*np.exp(-np.maximum(0,t-.012)*40)*(t>.012); return n*e*.5
def bass(m,d):
    t=tt(d); p=2*np.pi*f(m)*t; return (np.sin(p)+.35*np.sin(2*p)+.12*np.sin(3*p))*np.minimum(1,t/.008)*np.clip((d-t)/.06,0,1)*np.exp(-t*.9)
def noise(d,lo,hi,shape):
    t=tt(d); return bp(rng.standard_normal(len(t)),lo,hi)*shape(t/d)
def whoosh(t,g=.5,d=.9):
    x=noise(d,500,5000,lambda u:np.sin(np.pi*np.clip(u,0,1)**1.3)**2.2); y=noise(d,300,3500,lambda u:np.sin(np.pi*np.clip(u,0,1)**.9)**2.2)
    put(dry,t-d*.55,x,g*.5,-.5); put(dry,t-d*.4,y,g*.5,.5); put(wet,t-d*.5,x,g*.4)
def click(t,g=.5):
    q=tt(.05); x=np.sin(2*np.pi*1850*q)*np.exp(-q*160)+.5*np.sin(2*np.pi*620*q)*np.exp(-q*90)+.35*bp(rng.standard_normal(len(q)),2500,9000)*np.exp(-q*400)
    put(dry,t,x,g); put(dry,t+.075,x*.45,g*.7); put(wet,t,x,g*.18)
def key(t,g=.35): 
    q=tt(.03); x=bp(rng.standard_normal(len(q)),1500,7000)*np.exp(-q*190)+.4*np.sin(2*np.pi*900*q)*np.exp(-q*160); put(dry,t,x,g,rng.uniform(-.2,.2))
def boom(t,g=.8):
    q=tt(2.4); put(dry,t,np.sin(2*np.pi*(38*q+30/9*(1-np.exp(-9*q))))*np.exp(-q*2.2)*np.minimum(1,q/.004),g); put(wet,t,noise(1.2,80,900,lambda u:(1-u)**4),g*.5)

# ---- bigger instruments ----
def taiko(p=62,d=.9,br=1.):
    t=tt(d); return np.sin(2*np.pi*(p*t+p*.9/22*(1-np.exp(-22*t))))*np.exp(-t*5.5)*np.minimum(1,t/.002)+.35*br*bp(rng.standard_normal(len(t)),250,2600)*np.exp(-t*34)
def braam(m,d=2.6):
    t=tt(d); L=np.zeros(len(t)); Rr=np.zeros(len(t)); br=.25+.75*np.exp(-t*1.5)
    for k,(o,dt) in enumerate(((0,-.08),(0,.08),(12,-.05),(12,.06),(-12,0),(19,.04))):
        ph=2*np.pi*(f(m+o+dt)*t+rng.random()); s=sum(np.sin(ph*q)/q*br**(q*.28) for q in range(1,15)); (L if k%2 else Rr)[:]+=s*(.9 if k>1 else 1); 
        if k>3: L+=s*.5; Rr+=s*.5
    e=np.minimum(1,t/.03)*np.exp(-t*1.1)*np.clip((d-t)/.4,0,1); return np.stack([np.tanh(L*.7)*e,np.tanh(Rr*.7)*e],1)*.5
def spicc(m,g=1):   # short string stroke
    t=tt(.26); x=sum(sum(np.sin(2*np.pi*f(m+dt)*k*t+k+dt*50)/k for k in range(1,12)) for dt in(-.06,.05)); return bp(x,180,4200)*np.minimum(1,t/.008)*np.exp(-t*13)*.5
def strings(m,d,cut=3000,a=.12,vib=1):
    t=tt(d+.5); L=0;Rr=0
    for i,dt in enumerate((-.09,-.03,.04,.1)):
        ph=2*np.pi*np.cumsum(f(m+dt+vib*.13*np.sin(2*np.pi*(5.1+.2*i)*t+i)*np.minimum(1,t/.5)))/SR; s=sum(np.sin(ph*k+i)/k for k in range(1,12)); L=L+s*(1 if i%2 else .45); Rr=Rr+s*(.45 if i%2 else 1)
    e=np.minimum(1,t/a)*np.clip((d+.5-t)/.5,0,1)**1.4; return np.stack([bp(L,200,cut)*e,bp(Rr,200,cut)*e],1)*.25
def riser(t1,d,g=.2,lo=300,hi=9000):
    x=noise(d,lo,hi,lambda u:u**3); put(dry,t1-d,x,g,-.3); put(dry,t1-d,noise(d,lo*2,hi,lambda u:u**4),g,.3); put(wet,t1-d,x,g*.5)
    q=tt(d); s=np.sin(2*np.pi*(180*q+ 420/d*q**3/(3*d)*3))*(q/d)**3*np.clip((d-q)/.03,0,1); put(wet,t1-d,s,g*.45); put(dry,t1-d,s,g*.15)
def hit(t,g=1.,m=26,br=True):   # trailer impact: sub, drum, metal, air
    boom(t,.85*g); put(dry,t,taiko(52,1.2,1.6),.6*g); put(wet,t,taiko(70,.8,2),.35*g); put(wet,t,noise(1.6,2500,12000,lambda u:(1-u)**5),.13*g)
    if br: x=braam(m); putst(dry,t,x,.30*g); putst(wet,t,x,.16*g)
def rev(t1,m,d=1.2,g=.12): x=bell(m,d)[::-1]; put(wet,t1-d,x,g); put(dry,t1-d,x,g*.5)
bar=lambda n:n*BAR
CH=[dict(b=26,p=[50,57,62,65],a=[62,65,69,74]),dict(b=22,p=[50,53,58,65],a=[62,65,70,74]),dict(b=29,p=[53,57,60,65],a=[60,65,69,72]),dict(b=24,p=[52,55,60,67],a=[60,64,67,72])]
# --- 0-7.5  one wave in the dark
for n,p in((0,[38,45,50]),(1,[38,45,53]),(2,[36,43,52])):
    putst(dry,bar(n),pad(p,BAR,500+250*n,.9 if n==0 else .4,.9),.22); putst(wet,bar(n),pad([m+12 for m in p],BAR,900+300*n,.8,.8),.09)
for k in range(12):   # heartbeat, one per wave
    if k<11: put(dry,k*B,taiko(46,.6,.2),.20+.012*k); put(dry,k*B+.19,taiko(43,.4,.1),.10+.008*k)
q=tt(7.5); u=q/7.5; w=np.sin(2*np.pi*(110*q))*.5+np.sin(2*np.pi*(220*q+.6*np.sin(2*np.pi*.8*q)))*.3; put(wet,0,w*u*(.5+.5*np.sin(2*np.pi*2.1/6.283*q*3))*np.clip((7.5-q)/.1,0,1),.07)
for t0,m in((.9,69),(1.6,74),(2.75,77),(3.2,81),(4.4,76),(5.7,72),(6.3,74)): put(dry,t0,bell(m,2.6),.10,.3*np.sin(m)); put(wet,t0,bell(m,2.6),.12,-.3*np.sin(m))
click(2.75,.3); click(3.4,.25); whoosh(2.8,.25); riser(7.5,2.4,.20)
# --- 7.5-17.5 pillars; 35-50 flyover and pages: ostinato + drums
def groove(n,c,lev,mel=True):
    t0=bar(n); putst(duck,t0,pad(c['p'],BAR,1400+900*lev,.12,.6),.20); putst(wet,t0,pad(c['p'],BAR,1500,.3,.5),.06)
    for s in range(16):
        m=c['a'][[0,2,1,2,3,2,1,2,0,2,1,2,3,2,1,3][s]]; v=(.17 if s%4==0 else .10)*(.8+.35*lev); tm=t0+s*B/4
        put(duck,tm,spicc(m-12),v,-.4); put(duck,tm,spicc(m),v*(.35+.4*lev),.4); put(wet,tm,spicc(m),v*.25)
        if lev>.6: put(duck,tm+B/8,pluck(m+12,.4,1.),.035,.5*(-1)**s)
    for s,d in((0,.7),(.75,.25),(1.5,.5),(2,.4),(2.75,.25),(3,.9)): put(duck,t0+s*B,bass(c['b']+12,d*B*1.4),.24)
    pat=((0,1),(.75,.5),(1.5,.7),(2,.9),(2.75,.5),(3.25,.55),(3.5,.7)) 
    for s,v in pat: put(dry,t0+s*B,taiko(58+6*(s%1>0),.7,1+lev*.4),.34*v*(.75+.4*lev),.25*(-1)**int(s*4)); put(wet,t0+s*B,taiko(64,.5,1),.10*v)
    for k in(0,1,2,3): put(dry,t0+k*B,kick(),.30+.14*lev)
    if lev>.5:
        for k in(1,3): put(dry,t0+k*B,clap(),.24*lev); put(wet,t0+k*B,clap(),.12)
        for k in range(8): put(dry,t0+(k+.5)*B/2,hat(.05,60),.09*lev,.3)
hit(7.5,.95,26)
for i,n in enumerate((3,4,5,6)): groove(n,CH[i],[.35,.45,.6,.55][i])
for i in range(14): put(dry,7.6+i*.09,pluck(50+[0,3,7,12,15,19,24][i%7],.4,1.2),.07,-.6+.09*i)   # pillars springing up
for t0,m,d in((10,74,1.2),(11.25,77,1.2),(12.5,76,1.9),(14.4,72,.6),(15,79,1.2),(16.25,76,1.2)): x=strings(m,d,3200,.15); putst(dry,t0,x,.16); putst(wet,t0,x,.10)
whoosh(13.0,.5,1.4); riser(17.5,2.,.16)
# --- 17.5-27.5 the coating
hit(17.5,.7,26); q=tt(.5); z=np.sin(2*np.pi*(2400*q*np.exp(-q*3)))*np.exp(-q*9); put(dry,17.62,z,.10); put(wet,17.62,z,.16)
putst(dry,17.5,pad([38,45,50,57],2.4,900,.2,.5),.20)
land=[20,20.625,21.25,21.875,22.5,25]; Rv=[4.277,8.880,10.362,12.778,13.509,11.654,.335]; ed=[18]+land+[27.5]
for i in range(7):   # a tone whose level follows the reflected light
    d=ed[i+1]-ed[i]; q=tt(d); m=[69,71,72,74,76,77,69][i]; x=(np.sin(2*np.pi*f(m)*q)+.4*np.sin(2*np.pi*f(m+12)*q+np.sin(2*np.pi*5*q)))*np.minimum(1,q/.01)*np.clip((d-q)/.02,0,1); put(wet,ed[i],x,.055*Rv[i]/13.5); put(dry,ed[i],x,.03*Rv[i]/13.5)
for i,t0 in enumerate(land[:5]):
    whoosh(t0,.45,.5); put(dry,t0,taiko(60-3*i,1.,1.5),.62); put(dry,t0,kick(),.4); put(wet,t0,taiko(80,.5,2),.22); m=[50,53,57,60,62][i]; x=braam(m-12,1.0); putst(dry,t0,x,.12+.012*i); put(dry,t0,bell(m+24,1.6),.12,-.4+.2*i); put(wet,t0,bell(m+24,1.6),.12)
for k in range(16): put(dry,22.5+k*B/4,spicc([62,65,69,65][k%4]-12),.06+.007*k,.3*(-1)**k); put(dry,22.5+k*B/4,spicc([62,65,69,65][k%4]),.03+.006*k,-.3*(-1)**k)
putst(dry,22.5,pad([46,53,58,62],2.4,1300,.2,.2),.18); riser(24.93,2.3,.20); whoosh(25,.5,.6)
hit(25,1.0,22,True); putst(dry,25.1,pad([53,57,62,65,72],2.2,2200,.25,1.2),.20); putst(wet,25.1,pad([65,69,74],2.2,3500,.3,1.0),.12)
for k,m in enumerate((86,81,77,74)): put(wet,25.3+k*B/2,bell(m,2.2),.09,.4*(-1)**k)
whoosh(27.3,.5,1.2)
# --- 27.5-35 the sphere: rising a semitone at a time until it rings
boom(27.5,.5); 
for n,p in((11,[38,45,50,53]),(12,[34,46,50,53])): putst(dry,bar(n),pad(p,BAR,700+500*(n-11),.4,.5),.20)
for k in range(12): put(dry,27.5+k*B-0+(0 if k<8 else 99),taiko(46,.6,.2),.24); 
q=tt(2.5); u=q/2.5; ph=2*np.pi*np.cumsum(f(57+12*u**1.4))/SR; x=(np.sin(ph)+.5*np.sin(2*ph)+.25*np.sin(3*ph))*u**1.6*(.75+.25*np.sin(2*np.pi*(6+8*u)*q))*np.clip((2.5-q)/.03,0,1); put(dry,30,x,.10); put(wet,30,x,.12)
for k in range(30): put(dry,30+(k+.5)/30*2.5,(lambda q:np.sin(2*np.pi*(700+38*k)*q)*np.exp(-q*120))(tt(.05)),.05+.0015*k,.3*np.sin(k))
riser(32.5,2.4,.17); hit(32.5,.9,29,True)
for m,g in((69,.20),(81,.13),(88,.08),(76,.10)): put(dry,32.5,bell(m,4),g*.8,.2); put(wet,32.5,bell(m,4),g,-.2)
putst(dry,32.5,pad([53,57,60,65,69],2.3,2600,.05,.5),.26); putst(wet,32.5,strings(81,2.2,4500,.3),.10); riser(35,1.6,.18)
# --- 35-50 everything
hit(35,1.,26)
for i,n in enumerate((14,15,16,17,18,19)): groove(n,CH[[0,1,2,3,1,3][i]],[.8,.85,.95,1.,1.05,1.1][i])
for t0,m,d in((35,74,1.8),(36.9,77,.55),(37.5,82,1.8),(39.4,81,.55),(40,77,1.2),(41.25,76,.6),(41.875,77,.6),(42.5,79,1.8),(44.375,76,.6),(45,82,1.8),(46.875,81,.6),(47.5,79,1.2),(48.75,84,1.2)):
    x=strings(m,d,4200,.09); putst(dry,t0,x,.20); putst(wet,t0,x,.13); putst(dry,t0,strings(m-12,d,2600,.09),.15)
for t0 in(42.5,45,46.875): hit(t0,.6,CH[1]['b']+(0 if t0<46 else 2),False); whoosh(t0,.6,.7)
whoosh(48.5,.5,1.4); riser(50,2.0,.18)
for k in range(8): put(dry,48.75+k*B/4,taiko(66+k*2,.4,1.4),.20+.03*k,.3*(-1)**k)
# --- 50-60 the mark
boom(50,.6)
for t0,m,g in((51.25,50,.7),(51.875,53,.8)): whoosh(t0,.6,.8); put(dry,t0,taiko(56,1.1,1.6),.7*g); put(dry,t0,kick(),.5*g); put(wet,t0,taiko(80,.6,2),.3*g); putst(dry,t0,braam(m-12,1.0),.16)
whoosh(52.5,.6,.8); riser(52.45,1.9,.20); q=tt(.3); z=np.sin(2*np.pi*(3200*q*np.exp(-q*5)))*np.exp(-q*12); put(dry,52.36,z,.10)
hit(52.5,1.15,29); putst(dry,52.5,pad([41,48,53,57,60,64],3.4,2600,.04,2.4),.32); putst(wet,52.5,pad([53,57,60,64,67],3.4,2600,.1,2.4),.14)
x=strings(81,3.4,4200,.25); putst(dry,52.6,x,.11); putst(wet,52.6,x,.12); putst(dry,52.6,strings(69,3.4,3000,.25),.12)
for k,m in enumerate((65,69,72,76,79,84,88,91)): put(dry,53.75+k*B/4,bell(m,3),.10,-.5+.14*k); put(wet,53.75+k*B/4,bell(m,3),.10,.5-.14*k)
putst(dry,56.2,pad([41,53,57,60,65],1.6,1400,.6,2.2),.20)
for k,m in enumerate((77,76,72,69,65)): put(dry,55.625+k*B,bell(m,2.6),.09,.3*(-1)**k); put(wet,55.625+k*B,bell(m,2.6),.10)
# ---- buses ----
L=len(dry); e=np.ones(L)
for n in(3,4,5,6,14,15,16,17,18,19):
    for k in range(4): i=int((bar(n)+k*B)*SR); d=int(.30*SR); e[i:i+d]=np.minimum(e[i:i+d],.5+.5*(np.arange(d)/d)**1.4)
mix=dry+duck*e[:,None]*.9
irn=int(3.4*SR); q=np.arange(irn)/SR; M=2**int(np.ceil(np.log2(L+irn)))
for c in(0,1):
    ir=bp(rng.standard_normal(irn),180,7000)*np.exp(-q*1.9)*np.minimum(1,q/.015); ir/=np.sqrt((ir**2).sum()); mix[:,c]+=1.2*np.fft.irfft(np.fft.rfft(wet[:,c],M)*np.fft.rfft(ir,M),M)[:L]
mix=mix[:N]; tm=np.arange(N)/SR
mix*=np.interp(tm,[0,2,5,7.4,7.5,10,17.4,17.5,20,24.9,25,26,27.5,31,32.4,32.5,34.9,35,42.5,49.9,50,52.4,52.5,55,60],[.6,.62,.7,.85,1.1,1.25,1.45,1.0,.95,1.15,1.1,.8,.65,.75,1.0,1.05,1.0,1.5,1.65,1.75,.85,1.15,1.35,1.5,1.5])[:,None]
for c in(0,1):   # air: gentle shelf above 2.5 kHz, a little less mud
    Xf=np.fft.rfft(mix[:,c]); Fq=np.fft.rfftfreq(N,1/SR); mix[:,c]=np.fft.irfft(Xf*(1+1.1/(1+(2800/np.maximum(Fq,1))**2))*(1-.22*np.exp(-(np.log2(np.maximum(Fq,1)/45)/.9)**2)),N)
mix*=(np.minimum(1,tm/.05)*np.clip((D-tm)/1.4,0,1)**1.2)[:,None]
mix=np.tanh(mix/np.percentile(np.abs(mix),99.75)*.8); mix*=.86/np.abs(mix).max()
w=wave.open('score.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix,-1,1)*32767).astype('<i2').tobytes()); w.close()
r=np.sqrt((mix**2).mean(1)); print('rms dB per bar',[float(round(20*np.log10(np.sqrt((r[int(k*BAR*SR):int((k+1)*BAR*SR)]**2).mean())+1e-9),1)) for k in range(24)])
X=np.abs(np.fft.rfft(mix.mean(1)))**2; F=np.fft.rfftfreq(N,1/SR); print('band share %',[(a,float(round(100*X[(F>=a)&(F<b)].sum()/X.sum(),1))) for a,b in((20,60),(60,120),(120,300),(300,1000),(1000,3000),(3000,8000),(8000,20000))])
