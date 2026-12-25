import numpy as np, pandas as pd
from kedge import q, F, sg, cut
from edge import fit
q['adj']=0.; 
for sx in 'mw':
    for lv in (0,1):
        m=(q.sex==sx)&((q.lv>=2) if lv else (q.lv==1)); tr=(m&q.zc.notna()&(q.dt<cut)).values; w=fit(F.values[tr],q.zc.values[tr],q.y.values[tr],.004); q.loc[m,'adj']=F.values[m.values]@w[1:]
j=q[q.ok|(q.km.notna()&((q.ka-q.kb)<=6))].copy(); k=pd.read_pickle('k.pkl')
for h in ('24','12','6','3','45','15'): j['b'+h]=k['b'+h]; j['a'+h]=k['a'+h]
def side(j,b='kb',a='ka'):
    c=['sex','lv','sf','ev','dt','rd','bo']; A=j[c].assign(p=(j[b]+j[a])/200,a=j[a]/100,h=j.y,adj=j.adj,cl=j.km); B=j[c].assign(p=1-(j[b]+j[a])/200,a=1-j[b]/100,h=1-j.y,adj=-j.adj,cl=1-j.km); s=pd.concat([A,B]); s=s[s.p.between(.02,.985)]; s['fee']=np.ceil(7*s.a*(1-s.a))/100; s['pnl']=(s.h-s.a-s.fee)/(s.a+s.fee); s['mid']=(s.h-s.p)/s.p; return s
def rep(s,n): return f"{n:34s} n={len(s):5d} said {100*s.p.mean():.1f} got {100*s.h.mean():.1f} ({100*(s.h.mean()-s.p.mean()):+.1f}±{100*np.sqrt((s.p*(1-s.p)).sum())/max(1,len(s)):.1f}) roi ask+fee {100*s.pnl.mean():+.1f}%±{100*s.pnl.std()/np.sqrt(max(1,len(s))):.1f}  at the middle price {100*s.mid.mean():+.1f}%"
if __name__=='__main__':
    S=side(j)
    for lo,hi in ((.6,.7),(.7,.8),(.8,.85),(.85,.9),(.9,.94),(.94,.985)):
        z=S[S.p.between(lo,hi)]; print(rep(z,f'{lo}-{hi} all')); print(rep(z[z.adj>.05],f'{lo}-{hi} facts for him')); print(rep(z[z.adj<-.05],f'{lo}-{hi} facts against'))
    print(); 
    for y in ('2025','2026-0[1-4]','2026-0[5-8]','2026-(09|1)'): z=S[S.p.between(.9,.985)&S.dt.dt.strftime('%Y-%m').str.contains(y,regex=True)]; print(rep(z,'90%+ '+y))
    for sx in 'mw':
        for nm,l in (('tour',S.lv>=2),('second tier',S.lv==1)): print(rep(S[S.p.between(.88,.985)&(S.sex==sx)&l],f'88%+ {sx} {nm}'))
    print('\nbuying earlier'); 
    for h in ('24','12','6','3','45','15'):
        z=side(j[(j['a'+h]-j['b'+h]).between(1,6)],'b'+h,'a'+h); print(rep(z[z.p.between(.88,.985)],h+' before, 88%+')); print(rep(z[z.p.between(.7,.88)],h+' before, 70-88%')); print(rep(z[z.p.between(.3,.7)],h+' before, 30-70%'))
