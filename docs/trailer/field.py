import numpy as np, json
n,k=json.load(open('data/si.json')); m=n+1j*k; lam=642.; K=2*np.pi/lam
nz,nx=384,240; z=np.linspace(-960,960,nz); x=np.linspace(-600,600,nx); Z,X=np.meshgrid(z,x); R=np.hypot(X,Z)+1e-9; ct=Z/R; st=X/R   # signed sin: phi=0 / phi=pi half-planes joined
N=9
def sph(kind,rho):
    rho=rho.astype(complex); j=np.zeros((N+2,)+rho.shape,complex)
    M=N+40; f=[None]*(M+2); a=np.zeros_like(rho); b=np.full_like(rho,1e-30); J=np.zeros_like(j)   # downward recurrence
    for q in range(M,-1,-1):
        c=(2*q+3)/rho*b-a; a,b=b,c
        s=np.abs(b)>1e200
        if s.any(): a=np.where(s,a*1e-200,a); b=np.where(s,b*1e-200,b); J=np.where(s[None],J*1e-200,J)
        if q<=N+1: J[q]=b
    J*= (np.sin(rho)/rho/J[0])[None]
    if kind=='j': return J
    y=np.zeros_like(j); y[0]=-np.cos(rho)/rho; y[1]=-np.cos(rho)/rho**2-np.sin(rho)/rho
    for q in range(1,N+1): y[q+1]=(2*q+1)/rho*y[q]-y[q-1]
    return J+1j*y
def coeff(r):
    xs=np.array([K*r]); f=lambda kind,p:(lambda s:(s[1:N+1,0],np.array([p[0]*s[q-1,0]-q*s[q,0] for q in range(1,N+1)])))(sph(kind,p))
    jx,djx=f('j',xs+0j); hx,dhx=f('h',xs+0j); jm,djm=f('j',m*xs)   # z_n and [rho z_n]'
    a=(m*m*jm*djx-jx*djm)/(m*m*jm*dhx-hx*djm); b=(jm*djx-jx*djm)/(jm*dhx-hx*djm)
    c=(jx*dhx-hx*djx)/(jm*dhx-hx*djm); d=(m*jx*dhx-m*hx*djx)/(m*m*jm*dhx-hx*djm); return a,b,c,d
def field(r,R=R,ct=ct,st=st):
    a,b,c,d=coeff(r); ins=R<r; ji=sph('j',m*K*R); jo=sph('j',K*R+0j); ho=sph('h',np.maximum(K*R,K*r*.6)+0j)
    Er=np.where(ins,0,st*np.exp(1j*K*R*ct)); Et=np.where(ins,0,ct*np.exp(1j*K*R*ct)); p0=np.zeros_like(R); p1=np.ones_like(R)
    for q in range(1,N+1):
        if q>1: p0,p1=p1,((2*q-1)*ct*p1-q*p0)/(q-1)
        tau=q*ct*p1-(q+1)*p0; En=1j**q*(2*q+1)/(q*(q+1))
        def MN(s,rho): zq=s[q]; dz=(rho*s[q-1]-q*s[q])/rho; return p1*zq, q*(q+1)*st*p1*zq/rho, tau*dz
        Mt,Nr,Nt=MN(ji,m*K*R); Er+=ins*En*(-1j*d[q-1]*Nr); Et+=ins*En*(c[q-1]*Mt-1j*d[q-1]*Nt)
        hM,hN,hT=MN(ho,K*R)
        Er+=~ins*En*(1j*a[q-1]*hN); Et+=~ins*En*(1j*a[q-1]*hT-b[q-1]*hM)
    return Er,Et
# checks: Qsca against the site; plane wave recovered for a vanishing sphere; tangential E continuous at the surface
for r in (75,80):
    a,b,_,_=coeff(r); q=2/(K*r)**2*sum((2*i+3)*(abs(a[i])**2+abs(b[i])**2) for i in range(N)); print('Qsca',r,round(q,4))
Er,Et=field(1.); Ex=Er*st+Et*ct; print('plane wave err',np.abs(Ex-np.exp(1j*K*Z))[R>30].max())
th=np.linspace(.1,3,40); e=[field(80.,np.full(40,80*(1+s)),np.cos(th),np.sin(th)) for s in(-1e-6,1e-6)]; print('E_theta jump',np.abs(e[0][1]-e[1][1]).max(),' D_r jump',np.abs(m*m*e[0][0]-e[1][0]).max())
rad=np.linspace(40,90,26); out=np.zeros((26,nx,nz,4),'f4')
for i,r in enumerate(rad):
    Er,Et=field(r); Ex=Er*st+Et*ct; Ez=Er*ct-Et*st; I=np.abs(Ex)**2+np.abs(Ez)**2; out[i,...,0]=Ex.real; out[i,...,1]=Ex.imag; out[i,...,2]=np.sqrt(I); out[i,...,3]=Ez.real
print('peak |E| by radius',dict(zip(rad.round().astype(int).tolist()[::4],out[::4,...,2].max((1,2)).round(1).tolist())))
w=np.exp(-.5*(np.arange(-5,6)/1.5)**2); w/=w.sum()
for ax in (1,2): out=sum(k*np.roll(out,q,ax) for q,k in zip(range(-5,6),w))   # light smoothing for display only, so the jump at the surface does not tear the mesh
out.astype('f2').tofile('data/field.f16')
