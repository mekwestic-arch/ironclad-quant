import numpy as np, pandas as pd, numba as nb, time, sys
from elo import E, ll, SF
@nb.njit(cache=True)
def gamep(p):
    q=1-p; d=p*p/(p*p+q*q); return p**4*(1+4*q+10*q*q)+20*p**3*q**3*d
@nb.njit(cache=True)
def setp(pa,pb):          # chance A wins a set when he holds with pa, B with pb (tiebreak at 6-6 from points is added by the caller)
    return 0.
@nb.njit(cache=True)
def tbp(p,q):             # tiebreak: p = A's chance on his serve points, q = A's chance on B's serve points
    # plain table: A serves point 1, then two each
    M=np.zeros((9,9))
    M[0,0]=1.; w=0.
    for t in range(0,13):
        for i in range(max(0,t-7),min(7,t)+1):
            j=t-i
            if j<0 or j>7 or M[i,j]==0 or i==7 or j==7: continue
            a=((t+1)//2)%2==0; r=p if a else q
            if i+1==7:
                w+=M[i,j]*r if j<=5 else 0.
            if i==6 and j==6: continue
            M[i+1,j]+=M[i,j]*r; M[i,j+1]+=M[i,j]*(1-r)
    s=M[6,6]; x=p*q; y=(1-p)*(1-q); return w+s*x/(x+y)
@nb.njit(cache=True)
def setwin(sa,sb):        # points won on serve by A and by B -> chance A wins the set (average over who serves first)
    ha=gamep(sa); hb=gamep(sb); tot=0.
    for first in range(2):
        M=np.zeros((8,8)); M[0,0]=1.; w=0.
        for t in range(0,12):
            for i in range(0,7):
                j=t-i
                if j<0 or j>6 or M[i,j]==0: continue
                if (i==6 and j<=4) or (j==6 and i<=4): continue
                r=ha if (t+first)%2==0 else 1-hb
                M[i+1,j]+=M[i,j]*r; M[i,j+1]+=M[i,j]*(1-r)
        for j in range(0,5): w+=M[6,j]
        w+=M[7,5]; tb=tbp(sa,1-sb) if first==0 else 1-tbp(sb,1-sa); w+=M[6,6]*tb; tot+=w/2
    return tot
@nb.njit(cache=True)
def matchp(sa,sb,bo):
    s=setwin(sa,sb); 
    return s*s*(3-2*s) if bo==3 else s**3*(10-15*s+6*s*s)
@nb.njit(cache=True)
def run(a,b,y,sf,lv,day,bo,gs,oa,ob_,na,nb_,ret,n,K0,N0,PW,KS,DS,KL0,KL1,KG,GK,CN,GAP,GB,RT,F1,F2,mu,out,ob):
    S=np.zeros(n); R=np.zeros(n); OS=np.zeros((n,4)); OR=np.zeros((n,4)); C=np.zeros(n); L=np.full(n,-9999.); seen=np.zeros(n); first=np.array([0.,F1,F2,F2,F2])
    for i in range(len(a)):
        p,q=a[i],b[i]; s=sf[i]; l=lv[i]
        for z in (p,q):
            if seen[z]==0: seen[z]=1; S[z]=first[l]/2; R[z]=first[l]/2
        ga=day[i]-L[p] if L[p]>-9000 else 0; gb=day[i]-L[q] if L[q]>-9000 else 0
        sa=S[p]+OS[p,s]-R[q]-OR[q,s]; sb=S[q]+OS[q,s]-R[p]-OR[p,s]
        ea=mu[s]+sa; eb=mu[s]+sb; out[i,0]=ea; out[i,1]=eb; ob[i,0]=S[p]+OS[p,s]; ob[i,1]=R[p]+OR[p,s]; ob[i,2]=S[q]+OS[q,s]; ob[i,3]=R[q]+OR[q,s]; ob[i,4]=C[p]; ob[i,5]=C[q]
        w=KL0 if l==0 else (KL1 if l==1 else 1.)
        if ret[i]: w*=RT
        ka=K0/(C[p]+N0)**PW*w*(1+GB*min(max(ga-GAP,0),200)/100); kb=K0/(C[q]+N0)**PW*w*(1+GB*min(max(gb-GAP,0),200)/100)
        for z in range(4):
            OS[p,z]*=1-DS; OS[q,z]*=1-DS; OR[p,z]*=1-DS; OR[q,z]*=1-DS
        if na[i]>0:
            da=(oa[i]-ea)*na[i]/(na[i]+CN); db=(ob_[i]-eb)*nb_[i]/(nb_[i]+CN)
            S[p]+=ka*da; R[q]-=kb*da; S[q]+=kb*db; R[p]-=ka*db; OS[p,s]+=KS*ka*da; OR[q,s]-=KS*kb*da; OS[q,s]+=KS*kb*db; OR[p,s]-=KS*ka*db
            C[p]+=1; C[q]+=1
        elif gs[i]>=0:
            dd=(GK*(gs[i]-.5)-(ea-eb))/2*KG     # only the games are known: move serve and return together
            S[p]+=ka*dd; R[p]+=ka*dd; S[q]-=kb*dd; R[q]-=kb*dd; OS[p,s]+=KS*ka*dd; OR[p,s]+=KS*ka*dd; OS[q,s]-=KS*kb*dd; OR[q,s]-=KS*kb*dd
            C[p]+=1; C[q]+=1
        L[p]=day[i]; L[q]=day[i]
    return S,R,OS,OR,C,L
@nb.njit(cache=True)
def zs(out,bo):
    r=np.zeros(len(out))
    for i in range(len(out)):
        m=matchp(min(max(out[i,0],.3),.92),min(max(out[i,1],.3),.92),bo[i]); m=min(max(m,1e-5),1-1e-5); r[i]=np.log(m/(1-m))
    return r
LIM=dict(K0=(.05,2.),N0=(.2,40),PW=(.1,.9),KS=(0,2.5),DS=(0,.05),KL0=(.1,1.5),KL1=(.2,1.5),KG=(.1,2.),GK=(.2,1.2),CN=(0,200),GAP=(10,120),GB=(0,2),RT=(0,1.2),F1=(0,.1),F2=(0,.2))
class SR:
    def __init__(s,sex):
        s.e=E(sex); q=s.e.q; s.q=q; s.na=q.svpta.fillna(0).values.astype(float); s.nb=q.svptb.fillna(0).values.astype(float); s.oa=((q.w1a+q.w2a)/q.svpta).fillna(0).values; s.ob=((q.w1b+q.w2b)/q.svptb).fillna(0).values; bad=(s.na<20)|(s.nb<20); s.na[bad]=0; s.nb[bad]=0; s.bo=q.bo.values.astype(np.int64)
        ok=~bad&(q.lv>=2).values; s.mu=np.array([np.average(np.r_[s.oa[ok&(s.e.sf==k)],s.ob[ok&(s.e.sf==k)]],weights=np.r_[s.na[ok&(s.e.sf==k)],s.nb[ok&(s.e.sf==k)]]) for k in range(4)])
    def go(s,p):
        out=np.zeros((len(s.na),2)); ob=np.zeros((len(s.na),6)); e=s.e; s.st=run(e.a,e.b,e.y,e.sf,e.lv,e.day,s.bo,e.gs,s.oa,s.ob,s.na,s.nb,e.ret,e.n,*[float(p[k]) for k in LIM],s.mu,out,ob); return out,ob
    def score(s,p,m='tr'):
        out,_=s.go(p); k=getattr(s.e,m); z=zs(out[k],s.bo[k]); y=s.e.y[k]; return min((ll(c*z,y),c) for c in np.arange(.4,1.6,.05))
if __name__=='__main__':
    for sex in 'mw':
        e=SR(sex); print(sex,'service points won by surface H I C G',e.mu.round(3)); p=dict(K0=.6,N0=2.,PW=.5,KS=.35,DS=.005,KL0=.5,KL1=.75,KG=1.,GK=.55,CN=40.,GAP=20.,GB=.25,RT=.3,F1=.02,F2=.05); rng=np.random.default_rng(5); best=e.score(p); t=time.time(); sd=.25; print('start',best,round(time.time()-t,2))
        for it in range(900):
            q=dict(p)
            for k in rng.choice(list(LIM),rng.integers(1,4),replace=False): q[k]=float(np.clip(q[k]*np.exp(rng.normal(0,sd))+rng.normal(0,sd*.05*(LIM[k][1]-LIM[k][0])),*LIM[k]))
            r=e.score(q)
            if r[0]<best[0]: best=r; p=q
            if it%300==299: sd*=.6; print(sex,it,round(best[0],5),{k:round(v,3) for k,v in p.items()},round(time.time()-t),'s',flush=True)
        np.save(f'sr_{sex}.npy',p,allow_pickle=True); out,_=e.go(p); z=zs(out,e.bo); c=best[1]; y=e.e.y; pc=e.q.pc.values; k=e.e.te&~np.isnan(pc); print('test all',round(ll(c*z[e.e.te],y[e.e.te]),4),'| same matches: serve/return',round(ll(c*z[k],y[k]),4),'close',round(ll(np.log(pc[k]/(1-pc[k])),y[k]),4),k.sum(),'scale',round(c,2))
