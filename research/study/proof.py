# Try to break the finding: other groups, other times of day, Kalshi's own results, shuffled facts, and each fact left out.
import numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
import statsmodels.api as sm
from comp import x, pin, kal, sg, kz
k=pd.read_pickle('k.pkl'); k=k[~k.index.duplicated()]; x['res']=k.res; x['flip']=k.flip
for h in ('b24','a24','b12','a12','b6','a6','b3','a3','b45','a45','b15','a15'): x[h]=k[h]
C=['points','luck','surface','young','idle']; tour=x.lv>=2
def learn(cols,m): w=sm.Logit(x.y[m],np.c_[x.zc[m],x[cols][m]]).fit(disp=0); return np.asarray(w.params)[1:]
def table(q,adj,b='bid',a='ask',lo=.02,y=None):
    p=((x[b]+x[a])/200)[q].values; s=np.where(adj>0,1,-1); Y0=(x.y if y is None else y)[q].values; P=np.where(s>0,p,1-p); Y=np.where(s>0,Y0,1-Y0); A=np.where(s>0,x[a][q],100-x[b][q])/100; f=.07*A*(1-A); R=(Y-A-f)/(A+f); return pd.DataFrame({'e':np.abs(adj),'P':P,'Y':Y,'A':A,'R':R,'day':x.dt[q].dt.floor('D').values,'sex':x.sex[q].values,'lv':x.lv[q].values,'sf':x.sf[q].values,'rd':x.rd[q].values,'dt':x.dt[q].values,'i':q[q].index})
def line(t): return f'n={len(t):4d} said {100*t.P.mean():.1f} got {100*t.Y.mean():.1f} ({100*(t.Y-t.P).mean():+.1f}±{100*np.sqrt((t.P*(1-t.P)).sum())/max(1,len(t)):.1f}) roi {100*t.R.mean():+.1f}±{100*t.R.std()/np.sqrt(max(1,len(t))):.1f}'
if __name__=='__main__':
    c=learn(C,pin&tour); q=kal&tour; z=kz[q].values; adj=sg(z+x[C][q].values@c)-sg(z); T=table(q,adj)
    for lo in (.02,.03): 
        t=T[T.e>=lo]; print(f'\n>= {100*lo:.0f} points',line(t)); print('  by Kalshi settlement:',line(table(q&x.res.notna(),adj[x.res[q].notna().values],y=(x.res==1).astype(float)).query('e>=@lo')))
        for nm,g in (('sex','sex'),('level','lv'),('surface','sf')): print('  '+nm,' | '.join(f'{v}: {line(u)}' for v,u in t.groupby(g)))
        print('  by price',' | '.join(f'{a}: {line(u)}' for a,u in t.groupby(pd.cut(t.P,[0,.2,.35,.5,.65,.8,1]))))
        print('  by quarter',' | '.join(f'{a}: {line(u)}' for a,u in t.groupby(pd.PeriodIndex(t.dt,freq='Q'))))
        rng=np.random.default_rng(0); d=t.groupby('day').R.agg(['sum','size']); b=[]; 
        for _ in range(4000): s=d.sample(len(d),replace=True,random_state=int(rng.integers(1e9))); b.append(s['sum'].sum()/s['size'].sum())
        print('  roi by whole days resampled: 5%..95%',np.round(100*np.quantile(b,[.025,.05,.5,.95,.975]),1),'share below zero',np.mean(np.array(b)<0))
    print('\nother prices to buy at (facts and rule unchanged)')
    for h in ('24','12','6','3','45','15'):
        m=q&x['b'+h].notna()&((x['a'+h]-x['b'+h])<=6)&((x['a'+h]+x['b'+h])/200).between(.02,.98); p=((x['a'+h]+x['b'+h])/200)[m]; zz=np.log(p/(1-p)).values; ad=sg(zz+x[C][m].values@c)-sg(zz); t=table(m,ad,'b'+h,'a'+h); print(' ',h,'before:',line(t[t.e>=.02]),'|| 3+:',line(t[t.e>=.03]))
    print('\nleave one fact out')
    for o in C:
        cc=[a for a in C if a!=o]; w=learn(cc,pin&tour); ad=sg(z+x[cc][q].values@w)-sg(z); t=table(q,ad); print('  without',o,line(t[t.e>=.02]),'|| 3+:',line(t[t.e>=.03]))
    for o in C: w=learn([o],pin&tour); ad=sg(z+x[[o]][q].values@w)-sg(z); t=table(q,ad); u=t[t.e.rank(pct=True)>.8]; print('  only',o,'strongest fifth',line(u))
    print('\nshuffled facts (same weights, facts of other matches):'); r=[]
    for s in range(400):
        pm=np.random.default_rng(s).permutation(q.sum()); ad=sg(z+(x[C][q].values@c)[pm])-sg(z); t=table(q,ad); u=t[t.e>=.03]; r.append(u.R.mean())
    print('  roi of 3+ when shuffled: mean',round(100*np.mean(r),1),'highest of 400',round(100*np.max(r),1),'| real',round(100*T[T.e>=.03].R.mean(),1))
    print('\nweights learned on other spans'); 
    for nm,m in (('2021-23',pin&tour&(x.dt<'2024-01-01')),('2024-May25',pin&tour&(x.dt>='2024-01-01')),('all levels',pin&(x.lv>=1)),('men only',pin&tour&(x.sex=='m')),('women only',pin&tour&(x.sex=='w'))): w=learn(C,m); ad=sg(z+x[C][q].values@w)-sg(z); t=table(q,ad); print('  ',nm,dict(zip(C,w.round(3))),line(t[t.e>=.02]),'|| 3+:',line(t[t.e>=.03]))
