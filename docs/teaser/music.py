import numpy as np, wave
SR=48000; D=40.0; N=int(SR*D); B=.625; BAR=2.5; rng=np.random.default_rng(4)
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

# harmony: Dm9 | Bbmaj7 | Fmaj9 | C6/9
CH=[dict(b=38,p=[57,60,64,65],a=[62,69,72,76,77,76,72,69]),dict(b=34,p=[57,58,62,65],a=[65,69,70,74,77,74,70,69]),dict(b=41,p=[57,60,64,67],a=[65,69,72,76,79,76,72,69]),dict(b=36,p=[55,57,62,64],a=[64,67,69,74,76,74,69,67])]
bar=lambda n:n*BAR
# opening: drone, beam shimmer, three layer hits
putst(wet,0,pad([38,45,50],2.3,700,.4,.8),.10); putst(dry,0,pad([38,45,50],2.3,500,.3,.6),.16)
t=tt(2.6); g=np.clip(t/2.4,0,1)
sh=np.sin(2*np.pi*(300*t+170*t**2))*g**2*.05*(1+.4*np.sin(2*np.pi*11*t))*np.clip((2.6-t)/.12,0,1); put(wet,0,sh,1,.2); put(dry,0,sh,.4,-.2)
x=noise(2.5,1500,9000,lambda u:u**2.6); put(dry,0,x,.10,.3); put(wet,0,x,.10,-.3)
for i,m in enumerate((69,72,76)):
    put(dry,B*(i+2),bell(m,2.2),.20,(-.3,.3,0)[i]); put(wet,B*(i+2),bell(m+12,2),.12,(.3,-.3,0)[i]); put(dry,B*(i+2),pluck(m-12,.9),.16)
boom(2.5,.7)
# bars 1..13
for n in range(1,14):
    c=CH[(n-1)%4]; t0=bar(n); full=n>=2; rest=(n==6); last=(n==13)
    putst(duck,t0,pad(c['p'],BAR,1500+90*n,.35,.7),.20 if full else .22); putst(wet,t0,pad(c['p'],BAR,1300,.4,.6),.07)
    if not rest:
        if full:
            for k,(s,d) in enumerate(((0,.55),(.75,.25),(1.5,.5),(2.5,.45),(3.25,.4))): put(duck,t0+s*B,bass(c['b'],d*B*1.6),.21)
        else: put(duck,t0,bass(c['b'],2.3),.18)
    # arpeggio: 16ths, brighter as the film goes on
    st=np.arange(16)
    for s in st:
        if n==1 and s%2: continue
        if rest and s%4: continue
        m=c['a'][s%8]+(12 if (n>=10 and s%4==2) else 0); v=(.105 if s%4==0 else .07)*(1 if not n==1 else .8)
        tm=t0+s*B/4; pn=.45*np.sin(s*.9+n)
        put(duck,tm,pluck(m,.55,.75+.06*n),v,pn); put(wet,tm,pluck(m,.45,.8),v*.45,-pn)
        put(duck,tm+B*.75,pluck(m,.4,.5),v*.34,-pn)
    if full and not rest:
        for k in range(4): put(dry,t0+k*B,kick(),.44)
        for k in range(8):
            if k%2: put(dry,t0+k*B/2,hat(.09,38),.16,.15)
        for k in range(16):
            if n>=7 and k%2==1: put(dry,t0+k*B/4,hat(.035,110),.075,-.25)
        if n>=3:
            for k in(1,3): put(dry,t0+k*B,clap(),.20,.05); put(wet,t0+k*B,clap(),.07)
    if n in(5,9): # little fills into the next tool
        for k in range(4): put(dry,t0+3*B+k*B/4,hat(.06,60),.10+.03*k,.3)
# melody over the Atlas section
for t0,m,d in((25,81,1.5),(26.25,79,1),(27.5,77,1.5),(28.75,76,1),(30,81,1.5),(30.625,84,1.5),(31.25,86,2),(32.5,79,1.5),(33.75,76,1.5)):
    put(dry,t0,bell(m-12,2.4),.085,.2); put(wet,t0,bell(m,2.4),.06,-.2)
# final chord at 35: F major 9, beam and logo
boom(35,.85); putst(dry,35,pad([41,53,57,60,64,67],1.6,2600,.05,3.0),.26); putst(wet,35,pad([53,57,60,64,67],1.5,2200,.1,2.6),.12)
for k,m in enumerate((65,69,72,76,79,84)): put(dry,35+k*B/4,bell(m,3),.10,(-.5+.2*k)); put(wet,35+k*B/4,bell(m,3),.09,.5-.2*k)
for k,m in enumerate((77,76,72,69,72,65)): put(dry,36.25+k*B/2,pluck(m,.9),.07*(1-.1*k),.3*(-1)**k); put(wet,36.25+k*B/2,pluck(m,.9),.06)
# ---- interface sounds, same times as the picture ----
for t0 in(5,15,25,35): whoosh(t0,.55)
for t0 in(7.5,10.2,11.06,12.5,13.125,17.5,20,20.625,22.5,30): click(t0,.62)
key(7.915,.7); [key(10+a,.75) for a in(.375,.6875,1.25,1.31,1.37,1.43)]
for a,m in((8.166,74),(10.625,77),(10.9375,81),(11.5,86)): put(dry,a,pluck(m,.8,1.4),.13,.3); put(wet,a,pluck(m+12,.6),.07)  # structure redraws
# reflectance falls
q=tt(1.25); fr=1250*np.exp(-q*1.5)+170; x=np.sin(2*np.pi*np.cumsum(fr)/SR)*np.sin(np.pi*np.clip(q/1.25,0,1))**.7; put(dry,17.5,x,.085); put(wet,17.5,x,.10); boom(17.5,.42)
x=noise(.7,900,4500,lambda u:np.minimum(1,u*30)*(1-u)**2); put(dry,20.625,x,.13); put(wet,20.625,x,.12)
for k in range(6): put(dry,22.5+.0625*0+k*B/4+.15,pluck(74+[0,3,5,7,10,12][k],.4,1.3),.07,-.3+.12*k)  # six interfaces
# radius drag, one step per nanometre, then the resonance rings
for k in range(5): put(dry,26.25+(k+.5)/5*1.2,pluck(65+[0,2,4,7,9][k],.35,1.4),.10,-.2)
put(wet,27.5,bell(81,3),.12); put(dry,27.5,bell(69,3),.10)
x=noise(1.1,1200,9000,lambda u:np.sin(np.pi*u)**1.5); put(dry,30,x,.11,-.2); put(wet,30,x,.09,.4)
for k in range(20): put(dry,32.55+k*.056,(lambda q:np.sin(2*np.pi*(1500+22*k)*q)*np.exp(-q*140))(tt(.04)),.085,-.4+.04*k)
for a,m in((33.9,84),(33.98,88)): put(dry,a,bell(m-12,1.4),.10); put(wet,a,bell(m,1.4),.07)
# ---- buses ----
L=len(dry); e=np.ones(L)
for n in range(2,14):
    if n==6: continue
    for k in range(4):
        i=int((bar(n)+k*B)*SR); d=int(.34*SR); e[i:i+d]=np.minimum(e[i:i+d],.42+.58*(np.arange(d)/d)**1.4)
mix=dry+duck*e[:,None]*np.interp(np.arange(L)/SR,[0,5,15,15.1,17.5,25,32.4,35],[.8,.72,.8,.8,.88,.92,1,1])[:,None]
irn=int(2.6*SR); q=np.arange(irn)/SR; M=2**int(np.ceil(np.log2(L+irn)))
for c in(0,1):
    ir=bp(rng.standard_normal(irn),220,6500)*np.exp(-q*2.5)*np.minimum(1,q/.012); ir/=np.sqrt((ir**2).sum())
    mix[:,c]+=1.15*np.fft.irfft(np.fft.rfft(wet[:,c],M)*np.fft.rfft(ir,M),M)[:L]
mix=mix[:N]; mix-=mix.mean(0)
tm=np.arange(N)/SR; mix*=(np.minimum(1,tm/.02)*np.clip((D-tm)/1.6,0,1)**1.3)[:,None]
mix=np.tanh(mix/np.percentile(np.abs(mix),99.95)*.6); mix*=.89/np.abs(mix).max()
w=wave.open('score.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix,-1,1)*32767).astype('<i2').tobytes()); w.close()
