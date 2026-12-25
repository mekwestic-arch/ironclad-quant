import pandas as pd,numpy as np,pickle
K=pd.read_pickle('kal.pkl'); F=pd.read_pickle('idx.pkl'); q=K[K.mid.notna()&K.res.notna()&K.player_id.notna()&(K.wid<=8)].copy(); q['p']=q.mid/100; q=q.merge(F,on=['game_id','player_id','s'],how='inner'); q['e']=q.res-q.p; q['r']=q.groupby(['s','pos_']).D.rank(pct=True); q['fee']=.07*(q.ask/100)*(1-q.ask/100); q['roi_t']=q.res-(q.ask/100)-q.fee; q['roi_m']=q.res-(q.bid/100)
def cl(x,v): g=x.groupby('game_id')[v].agg(['sum','size']); m=g['sum'].sum()/g['size'].sum(); return 100*m, 100*np.sqrt(((g['sum']-m*g['size'])**2).sum())/g['size'].sum()
for lo,hi in ((.03,.08),(.08,.15),(.15,.25),(.25,.4),(.4,.6),(.6,.8),(.8,.95)):
    x=q[q.p.between(lo,hi)]
    for nm,z in (('all',x),('soft 40%',x[x.r>=.6]),('rest',x[x.r<.6])):
        a,b=cl(z,'e'); t,ts=cl(z,'roi_t'); m,ms=cl(z,'roi_m'); print(f'{lo:.2f}-{hi:.2f} {nm:9s} n={len(z):5d} said {100*z.p.mean():5.1f} hit {100*z.res.mean():5.1f}  diff {a:+.1f}±{b:.1f} | per $1 contract, taking the ask with Kalshi fee {t:+.1f}¢±{ts:.1f} ({100*t/(100*(z.ask/100+z.fee).mean()):+.0f}%), if filled at the bid {m:+.1f}¢±{ms:.1f}')
print('\nlong 8-25c soft, by season and stat'); x=q[q.p.between(.08,.25)&(q.r>=.6)]
for (y,s),z in x.groupby(['season','s']):
    if len(z)>=60: a,b=cl(z,'e'); print(f'  {y} {s:5s} n={len(z):4d} said {100*z.p.mean():.1f} hit {100*z.res.mean():.1f} diff {a:+.1f}±{b:.1f}')
for y,z in x.groupby('season'): a,b=cl(z,'e'); print(y,len(z),f'{a:+.2f}±{b:.2f}')
z=q[q.p.between(.08,.25)&(q.r<.6)]; print('not soft', {y:tuple(np.round(cl(g,'e'),2)) for y,g in z.groupby('season')})
w=q[(q.season==2026)&q.p.between(.08,.25)]; print('by week 2026 soft', {int(k):round(100*g.e.mean(),1) for k,g in w[w.r>=.6].groupby('week')})
