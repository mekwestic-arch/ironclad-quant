import pandas as pd,numpy as np
K=pd.read_pickle('d/K.pkl'); R=pd.read_pickle('d/RA.pkl'); X=pd.read_pickle('d/XA.pkl'); i=(R.S==2026)&R.m.isin(['PTS','REB','AST','3PM']); R=R[i]; X=X[i]
from side import R as RP
K['pf']=np.nan
fee=lambda p:.07*p*(1-p)
def res(cost,win,g):   # cost in $, incl fee
    pr=np.where(win,1-cost,-cost); roi=pr.sum()/cost.sum(); r=pr-roi*cost; c=pd.Series(r).groupby(np.asarray(g)).sum(); return roi*100,np.sqrt((c**2).sum())/cost.sum()*100
def line(n,d,side='yes',when=''):
    b,a=('bid','ask') if when=='' else ('b'+when,'a'+when); d=d[(d[b]>0)&(d[a]<100)]
    if len(d)<30: print(f'{n:52} few'); return
    p=(d[a] if side=='yes' else 100-d[b])/100; w=d.y if side=='yes' else ~d.y; mid=(d[a]+d[b])/200; mid=mid if side=='yes' else 1-mid
    t,se=res((p+fee(p)).values,w.values,d.gid); m,sm=res(mid.values,w.values,d.gid)
    print(f'{n:52} n={len(d):6} hit {w.mean()*100:5.1f}  ask {p.mean()*100:5.1f}  | buy at ask+fee {t:+6.1f}% +-{se:4.1f} | at the middle price, no fee {m:+6.1f}% +-{sm:4.1f}')
if __name__=='__main__':
    two=K[(K.bid>0)&(K.ask<100)&(K.off>=-60)]; tight=two[(two.ask-two.bid)<=4]; print('tight (<=4c)',len(tight))
    for s in('yes','no'):
        print('\nBUY',s.upper(),'just before tip'); line('all tight markets',tight,s)
        for q in('PTS','REB','AST','3PM'): line('  '+q,tight[tight.m==q],s)
        for lo,hi in((3,10),(10,20),(20,35),(35,50),(50,65),(65,80),(80,90),(90,97)):
            mid=(tight.bid+tight.ask)/2; mid=mid if s=='yes' else 100-mid; line(f'  priced {lo}-{hi}c',tight[(mid>=lo)&(mid<hi)],s)
