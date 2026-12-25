import numpy as np, pandas as pd, numba as nb, time
d=pd.read_pickle('d.pkl'); d=d[(d.win>0)&(d.wo==0)].reset_index(drop=True)
SF={'H':0,'I':1,'C':2,'G':3}
def arr(sex):
    q=d[d.sex==sex].copy(); ids={v:i for i,v in enumerate(pd.unique(pd.concat([q.a,q.b])))}; return q, q.a.map(ids).values, q.b.map(ids).values, len(ids)
@nb.njit(cache=True)
def run(a,b,y,sf,lv,day,gs,ret,n,K0,N0,PW,KS,DS,KL0,KL1,MG,GAP,GB,RT,SL,F1,F2,out,ob):
    # rating = overall + offset for the surface. gs: share of games, used to sharpen the result
    R=np.full(n,0.); O=np.zeros((n,4)); C=np.zeros(n); L=np.full(n,-9999.); lam=np.log(10)/400
    first=np.array([0.,F1,F2,F2,F2])
    seen=np.zeros(n)
    for i in range(len(a)):
        p,q=a[i],b[i]; s=sf[i]; l=lv[i]
        if seen[p]==0: seen[p]=1; R[p]=first[l]
        if seen[q]==0: seen[q]=1; R[q]=first[l]
        ga=day[i]-L[p] if L[p]>-9000 else 0; gb=day[i]-L[q] if L[q]>-9000 else 0
        ra=R[p]+O[p,s]; rb=R[q]+O[q,s]; e=1/(1+np.exp(-lam*(ra-rb))); out[i]=ra-rb; ob[i,0]=C[p]; ob[i,1]=C[q]; ob[i,2]=ga; ob[i,3]=gb; ob[i,4]=O[p,s]-O[q,s]
        ob[i,5]=R[p]; ob[i,6]=R[q]
        w=KL0 if l==0 else (KL1 if l==1 else 1.)
        if ret[i]: w*=RT
        ka=K0/(C[p]+N0)**PW*w*(1+GB*min(max(ga-GAP,0),200)/100); kb=K0/(C[q]+N0)**PW*w*(1+GB*min(max(gb-GAP,0),200)/100)
        t=y[i]
        if gs[i]>=0: t=(1-MG)*y[i]+MG*(1/(1+np.exp(-SL*(gs[i]-.5))))
        dd=t-e; R[p]+=ka*dd; R[q]-=kb*dd; ks=KS
        for z in range(4):
            O[p,z]*=1-DS; O[q,z]*=1-DS
        O[p,s]+=ks*ka*dd; O[q,s]-=ks*kb*dd
        C[p]+=1; C[q]+=1; L[p]=day[i]; L[q]=day[i]
    return R,O,C,L
def ll(z,y):
    p=1/(1+np.exp(-z)); p=np.clip(p,1e-6,1-1e-6); return -(y*np.log(p)+(1-y)*np.log(1-p)).mean()
P0=dict(K0=250.,N0=5.,PW=.4,KS=.5,DS=.01,KL0=.8,KL1=.9,MG=.0,GAP=45.,GB=0.,RT=.5,SL=9.,F1=120.,F2=330.)
class E:
    def __init__(s,sex):
        s.q,s.a,s.b,s.n=arr(sex); q=s.q; s.y=q.y.values; s.sf=q.sf.map(SF).values.astype(np.int64); s.lv=q.lv.values.astype(np.int64); s.day=(q.t.values/864e5); g=(q.g1+q.g2).values; s.gs=np.where((g>=10)&(q.ret.values==0),q.g1.values/np.maximum(g,1),-1.); s.ret=q.ret.values.astype(np.int64)
        s.ev=(q.lv>=2)&(q.ret==0)
        s.tr=(s.ev&(q.yr.between(2022,2024))).values; s.te=(s.ev&(q.yr>=2025)).values
    def go(s,p):
        out=np.zeros(len(s.a)); ob=np.zeros((len(s.a),7)); s.st=run(s.a,s.b,s.y,s.sf,s.lv,s.day,s.gs,s.ret,s.n,*[float(p[k]) for k in ('K0','N0','PW','KS','DS','KL0','KL1','MG','GAP','GB','RT','SL','F1','F2')],out,ob); return out,ob
    def score(s,p,m='tr'):
        out,_=s.go(p); k=getattr(s,m); z=out[k]*np.log(10)/400; y=s.y[k]; best=min((ll(c*z,y),c) for c in np.arange(.6,2.01,.05)); return best
if __name__=='__main__':
    import sys
    for sex in 'mw':
        e=E(sex); p=dict(P0,K0=250.,N0=3.,PW=.4 if sex=='m' else .48,KS=.5 if sex=='m' else .25,DS=.003,KL0=.5,KL1=.7,MG=.65,GAP=30.,GB=.3,RT=.4,SL=12.); rng=np.random.default_rng(4); best=e.score(p); t=time.time()
        lim=dict(K0=(50,900),N0=(.5,60),PW=(.1,.8),KS=(0,2.5),DS=(0,.05),KL0=(.1,1.5),KL1=(.2,1.5),MG=(0,1),GAP=(10,120),GB=(0,2),RT=(0,1.2),SL=(4,30),F1=(0,400),F2=(100,700)); sd=.25
        for it in range(1400):
            q=dict(p); 
            for k in rng.choice(list(lim),rng.integers(1,4),replace=False): q[k]=float(np.clip(q[k]*np.exp(rng.normal(0,sd))+rng.normal(0,sd*.05*(lim[k][1]-lim[k][0])),*lim[k]))
            r=e.score(q)
            if r[0]<best[0]: best=r; p=q
            if it%350==349: sd*=.6; print(sex,it,round(best[0],5),{k:round(v,3) for k,v in p.items()},round(time.time()-t),'s',flush=True)
        np.save(f'elo_{sex}.npy',p,allow_pickle=True); k=e.te&e.q.pc.notna().values; out,_=e.go(p); z=out*np.log(10)/400; c=best[1]; y=e.y; pc=e.q.pc.values; print('test all',round(ll(c*z[e.te],y[e.te]),4),'| same matches 2025-26: elo',round(ll(c*z[k],y[k]),4),'close',round(ll(np.log(pc[k]/(1-pc[k])),y[k]),4),k.sum(),'scale',c)
