import numpy as np, pandas as pd, statsmodels.api as sm, warnings, sys; warnings.filterwarnings('ignore'); import reg
x0=pd.read_pickle('x.pkl'); 
for z in 'ab': x0['ht_'+z]=x0['ht_'+z].where(x0['ht_'+z].between(150,225))
ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean(); sg=lambda z:1/(1+np.exp(-z))
for name,mask in (('tour',x0.lv>=2),('challenger',x0.lv==1),('itf',x0.lv==0)):
    q=x0[mask&x0.zc.notna()&(x0.wo==0)]; 
    for sex in 'mw':
        w=q[q.sex==sex]; y=w.y; m=sm.Logit(y,w[['zc']]).fit(disp=0); print(f'\n{name} {sex} n={len(w)} close slope {m.params.iloc[0]:.3f} +/- {m.bse.iloc[0]:.3f}  ll {ll(sg(w.zc),y):.4f}',end=' '); k=w.zo.notna(); print('open',round(ll(sg(w.zo[k]),y[k]),4),'close same',round(ll(sg(w.zc[k]),y[k]),4))
        # by price
        p=np.r_[sg(w.zc),1-sg(w.zc)]; yy=np.r_[y,1-y]; b=pd.cut(p,[0,.05,.1,.2,.3,.4,.5,.6,.7,.8,.9,.95,1]); g=pd.DataFrame({'p':p,'y':yy}).groupby(b).agg(n=('y','size'),p=('p','mean'),y=('y','mean')); g['d']=100*(g.y-g.p); g['se']=100*np.sqrt(g.p*(1-g.p)/g.n); print(g[['n','p','y','d','se']].round(3).T.to_string())
        f=reg.feats(w); f=f/f.std().replace(0,1); r=[]
        for c in f:
            if f[c].abs().max()==0: continue
            e=w.yr<=2024; t=[sm.Logit(y[s],np.c_[w.zc[s],f.loc[s,c]]).fit(disp=0).tvalues.iloc[1] if hasattr(sm.Logit(y[s],np.c_[w.zc[s],f.loc[s,c]]).fit(disp=0).tvalues,'iloc') else sm.Logit(y[s],np.c_[w.zc[s],f.loc[s,c]]).fit(disp=0).tvalues[1] for s in (e,~e)]; r.append((c,round(t[0],1),round(t[1],1)))
        print('adds to the closing price, t 2022-24 / 2025-26:',' '.join(f'{c}:{a}/{b}' for c,a,b in r))
