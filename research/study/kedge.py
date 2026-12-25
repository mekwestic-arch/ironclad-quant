import numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore'); import reg
from edge import fit, sg, ll
x0=pd.read_pickle('x.pkl')
for z in 'ab': x0['ht_'+z]=x0['ht_'+z].where(x0['ht_'+z].between(150,225))
k=pd.read_pickle('k.pkl'); x0=x0.set_index('i',drop=False); x0['kb']=k.bid; x0['ka']=k.ask; x0['km']=(k.bid+k.ask)/200; x0['ko']=(k.b12+k.a12)/200
q=x0[(x0.wo==0)&(x0.zc.notna()|x0.km.notna())].copy(); F=reg.feats(q); keep=['sr','elo','surf','rank','age','young','rust','rust90','cold','m3','m7','m14','long1','b2b','form','streak','retd','h2h','ht','lefty','exp']; sd=F[q.zc.notna()][keep].std(); F=F[keep]/sd
cut=pd.Timestamp('2025-06-01'); q['ok']=q.km.between(.03,.97)&((q.ka-q.kb)<=6)&(q.dt>=cut)
if __name__=='__main__':
    for nm,m in (('w challenger',(q.sex=='w')&(q.lv==1)),('w tour',(q.sex=='w')&(q.lv>=2)),('w all',q.sex=='w'),('m challenger',(q.sex=='m')&(q.lv==1)),('m tour',(q.sex=='m')&(q.lv>=2)),('m all',q.sex=='m')):
        tr=(m&q.zc.notna()&(q.dt<cut)).values; w=fit(F.values[tr],q.zc.values[tr],q.y.values[tr],.004); te=(m&q.ok).values; o=np.log(q.km/(1-q.km)).values[te]; X=F.values[te]; Y=q.y.values[te]; c=sg(o); p=sg(o+X@w[1:]); adj=p-c; s=adj>0; e=np.abs(adj); hit=np.where(s,Y,1-Y); pr=np.where(s,c,1-c); ask=np.where(s,q.ka.values[te],100-q.kb.values[te])/100; fee=np.ceil(7*ask*(1-ask))/100; pnl=(hit-ask-fee)/(ask+fee); r=[]
        for lo,hi in ((0,.01),(.01,.02),(.02,.03),(.03,.05),(.05,1)):
            z=(e>=lo)&(e<hi)
            if z.sum()>40: r.append(f'{100*lo:.0f}-{100*hi:.0f}pt n={z.sum()} said {100*e[z].mean():.1f} got {100*(hit[z]-pr[z]).mean():+.1f}±{100*np.sqrt((pr[z]*(1-pr[z])).sum())/z.sum():.1f} roi {100*pnl[z].mean():+.1f}%')
        z=e>=.02; print(nm,'n',te.sum(),'kalshi ll',round(ll(c,Y),5),'with facts',round(ll(p,Y),5),'|',' | '.join(r),f'|| 2pt+: n={z.sum()} got {100*(hit[z]-pr[z]).mean():+.2f}±{100*np.sqrt((pr[z]*(1-pr[z])).sum())/z.sum():.2f} roi {100*pnl[z].mean():+.1f}%±{100*pnl[z].std()/np.sqrt(z.sum()):.1f}')
