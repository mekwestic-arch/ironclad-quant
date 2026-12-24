import pandas as pd,numpy as np,lightgbm as lgb
from side import R,X,st
S=R.S.values; S4=(2023,2024,2025,2026); cols=[c for c in X.columns if not c.startswith('move:')]
F=X[cols].copy(); F.columns=[f'f{i}' for i in range(len(cols))]; F['fair']=R.pf; F['line']=R.line; logit=np.log(R.pf/(1-R.pf)).values; y=R.over.values.astype(int)
print('MODEL: trained on other seasons, scored on the season it never saw')
pred=np.zeros(len(R))
for s in S4:
    tr=S!=s; d=lgb.Dataset(F[tr],y[tr],init_score=logit[tr]); m=lgb.train(dict(objective='binary',learning_rate=.02,num_leaves=31,min_data_in_leaf=800,feature_fraction=.4,bagging_fraction=.7,bagging_freq=1,lambda_l2=20,verbose=-1,num_threads=2,seed=5),d,350); pred[~tr]=m.predict(F[~tr],raw_score=True)
R['adj']=pred
for nm,q,sd in(('Overs it likes most, top 1%',.99,1),('top 5%',.95,1),('top 10%',.90,1),('Unders it likes most, top 1%',.01,-1),('top 5%',.05,-1),('top 10%',.10,-1)):
    m=np.zeros(len(R),bool)
    for s in S4: t=np.quantile(pred[S==s],q); m|=(S==s)&((pred>=t) if sd>0 else (pred<=t))
    print(f'  {nm:32}',st(m,sd),'by season',[st(m&(S==s),sd)[2] for s in S4])
R[['adj']].to_pickle('d/adj.pkl')
print('\nIDENTITY: does last year\'s / first half\'s edge carry over?')
R['h']=R.groupby('S').D.rank(pct=True)>.5
def persist(key,a,b,mn):
    g=R.assign(e=(R.over-R.pf)); A=g[a].groupby(key).e.agg(['mean','size']); B=g[b].groupby(key).e.agg(['mean','size']); j=A.join(B,lsuffix='1',rsuffix='2').dropna(); j=j[(j.size1>=mn)&(j.size2>=mn)]; t=j[j.mean1>=j.mean1.quantile(.9)]; l=j[j.mean1<=j.mean1.quantile(.1)]
    return f"n={len(j)} corr {np.corrcoef(j.mean1,j.mean2)[0,1]:.2f} | best 10% Overs {np.average(t.mean1,weights=t.size1)*100:+.1f} -> {np.average(t.mean2,weights=t.size2)*100:+.1f} | worst 10% {np.average(l.mean1,weights=l.size1)*100:+.1f} -> {np.average(l.mean2,weights=l.size2)*100:+.1f}"
for s in S4:
    a=(S==s)&~R.h.values; b=(S==s)&R.h.values; print(s,'players ',persist('pid',a,b,60)); print(s,'player+stat',persist(['pid','m'],a,b,15)); print(s,'opponent+stat',persist(['opp','m'],a,b,40)); print(s,'team+stat',persist(['team','m'],a,b,40))
Q=R.assign(ref=R.refs.str.split('|')).explode('ref'); e=Q.over-Q.pf; A=e[(Q.S==2023)|(Q.S==2025)].groupby(Q.ref).agg(['mean','size']); B=e[(Q.S==2024)|(Q.S==2026)].groupby(Q.ref).agg(['mean','size']); j=A.join(B,lsuffix='1',rsuffix='2').dropna(); j=j[(j.size1>=800)&(j.size2>=800)]; print('referees n',len(j),'corr',round(np.corrcoef(j.mean1,j.mean2)[0,1],2))
