# Could anything from the future be hiding in the facts? Check the dates of the added tour rows and redo the test without anything that touches them.
import numpy as np, pandas as pd, json, warnings; warnings.filterwarnings('ignore')
from proof import x, pin, kal, sg, kz, C, learn, table, line, tour
raw={}
for l in open('master.jsonl'):
    r=json.loads(l)
    if r['t']>=1735689600000 and r['lv']>=2: raw[r['i']]=(r['v'],r.get('k',{}).get('close'),r.get('e',{}).get('t'),r.get('k',{}).get('exp'),r['t'],r['nt'] if 'nt' in r else None)
d=pd.DataFrame.from_dict(raw,orient='index',columns='v close et exp t nt'.split()); d['ct']=[pd.Timestamp(v).timestamp()*1000 if isinstance(v,str) else np.nan for v in d.close]; d['et']=[pd.Timestamp(v).timestamp()*1000 if isinstance(v,str) else np.nan for v in d.et] 
for nm,m in (('added rows',d.v==0),('normal rows',d.v>0)):
    u=d[m]; g=(u.et-u.t)/36e5; h=(u.ct-u.t)/36e5; print(nm,len(u),'| ESPN start minus our time, hours:',g.describe(percentiles=[.01,.05,.5,.95,.99]).round(1).to_dict()); print('   Kalshi close minus our time:',h.describe(percentiles=[.01,.05,.5,.95,.99]).round(1).to_dict())
# prior match of each player: was our time for it later than this match really started?
z=x[x.t>=1735689600000].copy(); z['real']=d.et.reindex(z.index); z['kc']=d.ct.reindex(z.index); z['best']=z.real.where(z.real.notna(),z.kc-2.0*36e5); lst={}; bad=[]
for i,a,b,s,t,bt,v in zip(z.index,z.a,z.b,z.sex,z.t,z.best,z.v):
    f=0
    for p in ((s,a),(s,b)):
        q=lst.get(p)
        if q and bt==bt and q[1]==q[1] and q[1]>=bt: f=1      # a match that really started after this one was already counted
        lst[p]=(i,bt,v)
    if f: bad.append(i)
print('matches where a later match was already counted:',len(bad),'of',len(z))
c=learn(C,pin&tour); q=kal&tour; zz=kz[q].values; T=table(q,sg(zz+x[C][q].values@c)-sg(zz)); T['bad']=T.i.isin(bad); T['x']=T.i.map(d.v)==0
ev=x.ev; mx=x[(x.v==0)&(x.lv>=2)&(x.dt>='2025-06-01')]; recent=set(); 
from collections import defaultdict
le=defaultdict(lambda:-1e18); touched=set()
for i,a,b,s,t,v in zip(x.index,x.a,x.b,x.sex,x.t,x.v):
    if t>=1748000000000:
        if le[(s,a)]>t-21*864e5 or le[(s,b)]>t-21*864e5 or v==0: touched.add(i)
    if v==0: le[(s,a)]=t; le[(s,b)]=t
T['tch']=T.i.isin(touched)
for nm,m in (('all',T.e>=0),('no possible order problem',~T.bad),('players untouched by added rows for 3 weeks',~T.tch),('touched',T.tch),('without May 2026',~T.dt.between('2026-04-28','2026-06-02'))): print(nm,line(T[m&(T.e>=.02)]),'|| 3+:',line(T[m&(T.e>=.03)]))
