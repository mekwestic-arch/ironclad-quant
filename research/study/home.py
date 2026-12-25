import json,gzip,numpy as np,pandas as pd,warnings; warnings.filterwarnings('ignore'); import statsmodels.api as sm
from proof import x, pin, kal, sg, kz, C, learn, table, line, tour
E={r[0]:r for r in json.load(gzip.open('/home/claude/ten/raw/espn.json.gz'))}; m={}
fix={'USA':'United States','United Kingdom':'Great Britain','England':'Great Britain','UK':'Great Britain','Czechia':'Czech Republic','Republic of Korea':'South Korea','Korea':'South Korea','UAE':'United Arab Emirates'}
g=lambda c:fix.get(c,c); cc={}
for l in open('master.jsonl'):
    r=json.loads(l)
    if 'e' in r and r['e'] and str(r['e']['id']) in E:
        e=E[str(r['e']['id'])]; v=g(e[3].split(',')[-1].strip()); A,B=e[13],e[14]; cc[v]=cc.get(v,0)+1
        # which of the two is our first player
        from_a = r['e'].get('a')==A[0] or r['e'].get('a')==A[1]
        ca,cb=(A,B) if str(r['e'].get('a')) in (A[0],A[1]) else (B,A); m[r['i']]=((g(ca[2])==v)*1-(g(cb[2])==v)*1,g(ca[2]),g(cb[2]),v)
print(len(m),list(m.items())[:3]); print(sorted(cc.items(),key=lambda q:-q[1])[:45])
h=pd.DataFrame.from_dict(m,orient='index',columns=['home','ca','cb','v']); x['home']=h.home.reindex(x.index); 
for nm,q,off in (('pinnacle 2025-26',x.zc.notna()&(x.wo==0)&tour&x.home.notna(),x.zc),('kalshi',kal&tour&x.home.notna(),kz),('pin Jan-May25',pin&tour&x.home.notna(),x.zc)):
    t=sm.Logit(x.y[q],np.c_[off[q],x[C][q],x.home[q]]).fit(disp=0); print(nm,q.sum(),'home played',int((x.home[q]!=0).sum()),'home coef',np.asarray(t.params)[-1].round(3),'t',np.asarray(t.tvalues)[-1].round(2))
