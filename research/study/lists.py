# Fix the lists and slips on paper before building them: rule learned before June 2025, tried on everything since, at Kalshi's asking price plus its fee.
import numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
import statsmodels.api as sm
from proof import x, pin, kal, sg, kz, C, learn, tour
c=learn(C,pin&tour); print('learned before Jun 25',dict(zip(C,c.round(4))))
al=(x.wo==0)&tour&(x.dt>='2021-01-01')&(kal|x.zc.notna()); off=np.where(kal,kz,x.zc); w=sm.Logit(x.y[al],np.c_[off[al],x[C][al]]).fit(disp=0); print('all data',al.sum(),dict(zip(['price']+C,np.asarray(w.params).round(4))),'t',np.asarray(w.tvalues).round(1)); f1=np.asarray(w.params)[1:]
w2=sm.Logit(x.y[al],x[C][al],offset=off[al]).fit(disp=0); print('with the price left as is',dict(zip(C,np.asarray(w2.params).round(4))),'t',np.asarray(w2.tvalues).round(1))
q=kal&(x.lv>=1); d=x[q].copy(); d['z']=kz[q]; d['adj']=np.where(d.lv>=2,d[C].values@c,0.)
def side(d,s):
    a,b=('a','b') if s==1 else ('b','a'); o=pd.DataFrame({'i':d.index,'dt':d.dt,'sex':d.sex,'lv':d.lv,'sf':d.sf,'rd':d.rd,'ev':d.ev,'n':d['n'+a],'o':d['n'+b],'k':d.km if s==1 else 1-d.km,'c':sg(s*(d.z+d.adj)),'ask':(d.ask if s==1 else 100-d.bid)/100,'y':d.y if s==1 else 1-d.y,'S':d['S'+a],'R':d['R'+a],'So':d['S'+b],'Ro':d['R'+b],'ro':d['r2' if s==1 else 'r1'],'rme':d['r1' if s==1 else 'r2']}); o['cost']=o.ask+.07*o.ask*(1-o.ask); o['roi']=(o.y-o.cost)/o.cost; o['gap']=o.c-o.k; return o
T=pd.concat([side(d,1),side(d,-1)]).reset_index(drop=True); T['day']=T.dt.dt.floor('D'); T['tot']=T.So+T.Ro
# softness against the tour's own top 100 at that moment: rank the opponent's total among recent tour players ranked 1-100
T['soft']=np.nan
for sx in 'mw':
    u=x[(x.sex==sx)&(x.lv>=2)&(x.dt>='2024-06-01')]; pts=pd.concat([pd.DataFrame({'dt':u.dt,'id':u.a,'r':u.r1,'sf':u.sf,'t':u.Sa+u.Ra}),pd.DataFrame({'dt':u.dt,'id':u.b,'r':u.r2,'sf':u.sf,'t':u.Sb+u.Rb})]); pts=pts[pts.r<=100].sort_values('dt'); m=(T.sex==sx)
    for (mo,sf),g in T[m].groupby([T.dt.dt.to_period('M'),'sf']):
        t0=mo.start_time; z=pts[(pts.dt<t0)&(pts.dt>=t0-pd.Timedelta(days=370))&(pts.sf==sf)].groupby('id').t.last(); 
        if len(z)<40: z=pts[(pts.dt<t0)&(pts.dt>=t0-pd.Timedelta(days=370))].groupby('id').t.last()
        s=np.sort(z.values)[::-1]; T.loc[g.index,'soft']=np.clip(1+100*np.searchsorted(-s,-g.tot.values)/len(s),1,100)
T['qw']=T.groupby(['sex','lv']).So.rank(pct=True); T['qt']=T.groupby(['sex','lv']).tot.rank(pct=True)
def rep(n,t):
    f=lambda u:f'n={len(u):4d} ({len(u)/max(1,u.day.nunique()):.1f}/day on {u.day.nunique()} days) price {100*u.k.mean():.1f} ours {100*u.c.mean():.1f} won {100*u.y.mean():.1f} roi {100*u.roi.mean():+.1f}±{100*u.roi.std()/np.sqrt(max(1,len(u))):.1f}'; print(f'{n:46s}',f(t),'| 2025',f'{100*t[t.dt<"2026"].roi.mean():+.1f}','| 2026',f'{100*t[t.dt>="2026"].roi.mean():+.1f} n={(t.dt>="2026").sum()}')
if __name__=='__main__':
    t=T[T.lv>=2]; u=t[t.gap>=.03]; rep('underrated 3+',u); rep('  of those 50%+',u[u.c>=.5]); rep('  of those 60%+',u[u.c>=.6]); rep('  of those under 50%',u[u.c<.5]); rep('underrated 2-3',t[(t.gap>=.02)&(t.gap<.03)]); rep('  50%+',t[(t.gap>=.02)&(t.gap<.03)&(t.c>=.5)]); rep('gap 1-2',t[(t.gap>=.01)&(t.gap<.02)]); rep('gap 1-2, 60%+',t[(t.gap>=.01)&(t.gap<.02)&(t.c>=.6)])
    for lo in (70,85,95,100): rep(f'opponent softness {lo}+, 55-85%',t[(t.soft>=lo)&t.c.between(.55,.85)])
    rep('  softness 85+, 55-85%, gap>=0',t[(t.soft>=85)&t.c.between(.55,.85)&(t.gap>=0)]); rep('  softness 85+, 55-85%, gap>=1',t[(t.soft>=85)&t.c.between(.55,.85)&(t.gap>=.01)]); rep('  toughest quarter opp',t[(t.soft<=25)&t.c.between(.35,.85)])
    for nm,l in (('tour',T.lv>=2),('second tier',T.lv==1),('all',T.lv>=1)):
        v=T[l&(T.c>=.8)&(T.c<=.97)]; rep(f'likely 80%+ {nm}',v); rep('   weak server (bottom quarter)',v[v.qw<=.25]); rep('   weak overall (bottom quarter)',v[v.qt<=.25]); rep('   gap>=0',v[v.gap>=0]); rep('   gap>=0 & weak',v[(v.gap>=0)&(v.qt<=.25)]); rep('   gap<0',v[v.gap<0])
    rep('75%+ tour',t[(t.c>=.75)&(t.c<=.97)]); rep('75%+ tour gap>=.5',t[(t.c>=.75)&(t.c<=.97)&(t.gap>=.005)]); rep('75%+ tour gap>=1',t[(t.c>=.75)&(t.c<=.97)&(t.gap>=.01)]); rep('65%+ tour gap>=1.5',t[(t.c>=.65)&(t.c<=.97)&(t.gap>=.015)]); rep('every favorite, tour',t[t.k>.5]); rep('every favorite, all',T[T.k>.5])
    T.to_pickle('T.pkl')
