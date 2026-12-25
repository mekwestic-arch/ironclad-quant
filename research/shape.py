"""Spread of results around the usual, by stat; same-game pairs; quarterbacks' running."""
import pandas as pd,numpy as np,warnings,itertools; warnings.filterwarnings('ignore')
from final_w import P, M, run
import fit
from usual import S,usual
P=P[P.season>=2021].copy()
print('--- spread: sd = a * usual^b')
for s,ps,lo in (('PASS',['QB'],120),('ATT',['QB'],18),('CMP',['QB'],12),('PTD',['QB'],.6),('INT',['QB'],.3),('RUSH',['RB'],10),('RUSH',['QB'],4),('CAR',['RB'],4),('RECY',['WR'],10),('RECY',['TE'],8),('RECY',['RB'],5),('REC',['WR'],1),('REC',['TE'],1),('REC',['RB'],.8),('RR',['RB'],15),('PR',['QB'],120)):
    d=P[P.pos.isin(ps)&(P['u_'+s]>=lo)&(P['n_'+s]>1.2)]; u=d['u_'+s].values; y=d[S[s]].values; k=y.sum()/u.sum(); b=pd.qcut(u,6,duplicates='drop'); g=pd.DataFrame({'u':u*k,'r':(y-u*k)**2}).groupby(b).mean(); B=np.polyfit(np.log(g.u),.5*np.log(g.r),1); print(f"{s:5s}{'/'.join(ps):4s} n={len(d):5d} sd = {np.exp(B[1]):.2f} * u^{B[0]:.2f}   at typical u={np.median(u*k):.1f}: {np.exp(B[1])*np.median(u*k)**B[0]:.1f}   bias x{k:.2f}")
print('--- quarterback running'); fit.P=P if False else fit.P
fit.run('RUSH',['QB'],8,['pos_RUSH_all','d_ypc','d_rsuc','fav7','tot','windy'],seas=(2020,2026))
# same-game pairs: correlation of (actual - usual)/sd between roles
Q=P[P['n_SNAP']>1.2].copy(); Q['rk']=Q[Q.pos.isin(['WR','TE','RB'])].groupby(['game_id','team','pos'])['u_TGT'].rank(ascending=False,method='first'); Q['rkr']=Q[Q.pos=='RB'].groupby(['game_id','team'])['u_CAR'].rank(ascending=False,method='first'); Q['rkq']=Q[Q.pos=='QB'].groupby(['game_id','team'])['attempts'].rank(ascending=False,method='first')
role={}
def take(name,m,s): d=Q[m][['game_id','team','u_'+s,S[s]]].copy(); u=np.maximum(d['u_'+s],.1); d[name]=(d[S[s]]-u)/np.sqrt(u); role[name]=d.set_index(['game_id','team'])[name]; role[name]=role[name][~role[name].index.duplicated()]
for s in ('PASS','PTD','CMP','ATT','INT'): take('QB '+s,(Q.rkq==1),s)
take('QB RUSH',(Q.rkq==1),'RUSH')
for s in ('RUSH','CAR','REC','RECY','RR','TD'): take('RB1 '+s,(Q.rkr==1),s)
for s in ('RUSH','CAR'): take('RB2 '+s,(Q.rkr==2),s)
for n,p,r in (('WR1','WR',1),('WR2','WR',2),('WR3','WR',3),('TE1','TE',1)):
    for s in ('RECY','REC','TD'): take(f'{n} {s}',(Q.pos==p)&(Q.rk==r),s)
A=pd.DataFrame(role); C=A.corr(min_periods=400).round(2); pd.set_option('display.width',260); print(C.to_string())
# across teams
g=pd.read_pickle('games.pkl'); opp={}; 
for r in g.itertuples(): opp[(r.game_id,r.home_team)]=r.away_team; opp[(r.game_id,r.away_team)]=r.home_team
Bx=A.copy(); Bx.index=pd.MultiIndex.from_tuples([(a,opp.get((a,b),'?')) for a,b in A.index],names=A.index.names); X=A.join(Bx,rsuffix=' opp'); cols=['QB PASS','QB PTD','RB1 RUSH','RB1 REC','WR1 RECY','WR2 RECY','TE1 RECY']; print(X.corr().loc[cols,[c+' opp' for c in cols]].round(2).to_string())
