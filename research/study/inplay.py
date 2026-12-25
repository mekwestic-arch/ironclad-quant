import numpy as np, pandas as pd, numba as nb, json
from sr import gamep, tbp, matchp
from scipy.optimize import minimize
@nb.njit(cache=True)
def set_from(ha,hb,tb0,ga,gb,srv):   # chance A wins this set from ga-gb with srv serving (0 A, 1 B); ha, hb = chance to hold; tb0 = chance A wins a tiebreak
    M=np.zeros((9,9)); M[ga,gb]=1.; w=0.
    for i in range(ga,8):
        for j in range(gb,8):
            m=M[i,j]
            if m==0: continue
            if (i>=6 and i-j>=2) or i==7: w+=m; continue
            if (j>=6 and j-i>=2) or j==7: continue
            if i==6 and j==6: w+=m*tb0; continue
            k=(i+j-ga-gb+srv)%2; r=ha if k==0 else 1-hb
            M[i+1,j]+=m*r; M[i,j+1]+=m*(1-r)
    return w
@nb.njit(cache=True)
def match_from(sa,sb,bo,s1,s2,ga,gb,srv):   # srv 0/1, or 2 when unknown
    ha=gamep(sa); hb=gamep(sb); t=(tbp(sa,1-sb)+1-tbp(sb,1-sa))/2; full=(set_from(ha,hb,t,0,0,0)+set_from(ha,hb,t,0,0,1))/2
    cur=(set_from(ha,hb,t,ga,gb,0)+set_from(ha,hb,t,ga,gb,1))/2 if srv==2 else set_from(ha,hb,t,ga,gb,srv)
    need=bo//2+1
    # chance to win the match with a, b sets still needed, full sets ahead
    W=np.zeros((need+1,need+1)); 
    for i in range(need+1):
        for j in range(need+1):
            if i==0: W[i,j]=1.
            elif j==0: W[i,j]=0.
    for i in range(1,need+1):
        for j in range(1,need+1): W[i,j]=full*W[i-1,j]+(1-full)*W[i,j-1]
    if s1>=need: return 1.
    if s2>=need: return 0.
    a=need-s1; b=need-s2; return cur*W[a-1,b]+(1-cur)*W[a,b-1]
@nb.njit(cache=True)
def split(p,mu,bo):  # serve-point chances of both players that give pregame chance p
    lo,hi=-.45,.45
    for _ in range(34):
        d=(lo+hi)/2; v=matchp(min(max(mu+d/2,.3),.92),min(max(mu-d/2,.3),.92),bo)
        if v<p: lo=d
        else: hi=d
    return (lo+hi)/2
@nb.njit(cache=True)
def share(d,mu):    # expected share of games
    ha=gamep(min(max(mu+d/2,.3),.92)); hb=gamep(min(max(mu-d/2,.3),.92)); return (ha+1-hb)/2
@nb.njit(cache=True)
def live(p,mu,bo,s1,s2,ga,gb,srv,g1,g2,K,N):   # g1,g2 games so far in the match. K, N: how fast today's play moves the opinion
    d=split(p,mu,bo); n=g1+g2
    if n>0: d+=K*((g1/n)-share(d,mu))*n/(n+N)
    return match_from(min(max(mu+d/2,.3),.92),min(max(mu-d/2,.3),.92),bo,s1,s2,ga,gb,srv)
@nb.njit(cache=True,parallel=True)
def many(P,MU,BO,S1,S2,GA,GB,SV,G1,G2,K,N):
    o=np.zeros(len(P))
    for i in nb.prange(len(P)): o[i]=live(P[i],MU[i],BO[i],S1[i],S2[i],GA[i],GB[i],SV[i],G1[i],G2[i],K,N)
    return o
MU={('m','H'):.637,('m','I'):.649,('m','C'):.616,('m','G'):.655,('w','H'):.569,('w','I'):.570,('w','C'):.552,('w','G'):.586}
if __name__=='__main__':
    d=pd.read_pickle('d.pkl'); d=d[d.pc.notna()&(d.ret==0)&(d.wo==0)&(d.ns>=2)]; S={}
    for l in open('master.jsonl'):
        x=json.loads(l)
        if len(x['sets'])>=2: S[x['i']]=x['sets']
    R=[]
    for i,sex,sf,lv,bo,p,y in zip(d.i,d.sex,d.sf,d.lv,d.bo,d.pc,d.y):
        s=S.get(i); 
        if not s: continue
        a=b=g1=g2=0
        for k,q in enumerate(s[:-1]):
            if max(q[0],q[1])>7: break
            a+=q[0]>q[1]; b+=q[1]>q[0]; g1+=q[0]; g2+=q[1]; R.append((sex,sf,lv,bo,p,y,k+1,a,b,g1,g2))
    r=pd.DataFrame(R,columns='sex sf lv bo p y k a b g1 g2'.split()); r['mu']=[MU[(a,b)] for a,b in zip(r.sex,r.sf)]; print(len(r)); ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
    def f(v,q): 
        z=many(q.p.values,q.mu.values,q.bo.values.astype(np.int64),q.a.values.astype(np.int64),q.b.values.astype(np.int64),np.zeros(len(q),np.int64),np.zeros(len(q),np.int64),np.full(len(q),2),q.g1.values.astype(float),q.g2.values.astype(float),float(v[0]),float(abs(v[1]))); return ll(np.clip(z,1e-6,1-1e-6),q.y.values),z
    for sex in 'mw':
        q=r[r.sex==sex]; best=min((f((K,N),q.sample(min(len(q),60000),random_state=1))[0],K,N) for K in (0,.1,.2,.3,.4,.5,.6,.8) for N in (1,8,20,40,80)); print(sex,'best K,N',best,'no learning',f((0,1),q)[0])
        _,z=f(best[1:],q); print('calibration after each set'); b=pd.cut(z,[0,.02,.05,.1,.2,.3,.4,.5,.6,.7,.8,.9,.95,.98,1]); print(pd.DataFrame({'z':z,'y':q.y.values}).groupby(b).agg(n=('y','size'),said=('z','mean'),got=('y','mean')).round(3).T.to_string())
        for k in (1,2,3): 
            m=(q.k==k).values; print('after set',k,m.sum(),'ll',round(ll(np.clip(z[m],1e-6,1-1e-6),q.y.values[m]),4),'price only',round(ll(q.p.values[m],q.y.values[m]),4))
