import numpy as np, pandas as pd, statsmodels.api as sm, warnings, reg; warnings.filterwarnings('ignore')
x0=pd.read_pickle('x.pkl'); 
for z in 'ab': x0['ht_'+z]=x0['ht_'+z].where(x0['ht_'+z].between(150,225))
q=x0[x0.zc.notna()&(x0.wo==0)]; F=reg.feats(q); F=F/F.std()
use=['elo','sr','surf','rank','age','young','rust90','cold','m3','m7','m14','long1','b2b','form','streak','retd','h2h','ht','lefty','exp']
for n,m in (('w challenger',(q.sex=='w')&(q.lv==1)),('w itf',(q.sex=='w')&(q.lv==0)),('w tour',(q.sex=='w')&(q.lv>=2)),('m challenger',(q.sex=='m')&(q.lv==1)),('m itf',(q.sex=='m')&(q.lv==0)),('m tour',(q.sex=='m')&(q.lv>=2))):
    X=np.c_[q.zc[m],F.loc[m,use]]; r=sm.Logit(q.y[m],X).fit(disp=0); c=pd.Series(r.params.values if hasattr(r.params,'values') else r.params,index=['price']+use); t=pd.Series(r.tvalues.values if hasattr(r.tvalues,'values') else r.tvalues,index=c.index); print(n,m.sum(),' '.join(f'{k}:{c[k]:+.3f}({t[k]:+.1f})' for k in c.index if k=='price' or abs(t[k])>1.6))
# women's second tier: what kinds of events, and does it hold year by year and when the odds are fresh?
m=(q.sex=='w')&(q.lv==1); print(q[m].groupby(q.ev.str.extract(r'^(\w+)')[0]).size().sort_values().tail(14).to_dict())
