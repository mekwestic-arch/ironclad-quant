"""Everything known before each game that could move a player off his usual numbers. Strictly earlier games only."""
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
from usual import P,S,usual
H={'PASS':(5,.4),'ATT':(5,.4),'CMP':(5,.4),'PTD':(12,.8),'INT':(12,.8),'RUSH':(5,.4),'CAR':(3.5,.4),'RECY':(10,.5),'REC':(8,.4),'TGT':(6,.4),'RR':(6,.4),'PR':(6,.4),'TD':(14,.8),'SNAP':(3,.4)}
for s,(h,c) in H.items():
    P['u_'+s],w=usual(P[S[s]].values.astype(float),h,c); P['n_'+s]=w
P['y_ypa']=P.passing_yards; 
g=pd.read_pickle('games.pkl'); g['ord']=g.season*100+g.week
# a player's first games have no usual: leave them out of the sums on both sides
def allowed(stat, pos, k, half=8, carry=.35):
    """ratio of what a position got against each defense to what those players usually get; earlier games only, recent ones count more"""
    m=P.pos.isin(pos)&P['u_'+stat].notna(); d=P[m].groupby(['opponent_team','ord','season']).agg(A=(S[stat],'sum'),E=('u_'+stat,'sum')).reset_index().sort_values(['opponent_team','ord'])
    lg=d.A.sum()/d.E.sum(); out={}; dec=.5**(1/half)
    for t,x in d.groupby('opponent_team'):
        a=e=0.0; ps=None
        for o,s,A,E in zip(x.ord,x.season,x.A,x.E):
            if ps is not None and s!=ps: a*=carry; e*=carry
            out[(t,o)]=np.log((a+k*lg)/(lg*(e+k))); a=a*dec+A; e=e*dec+E; ps=s
    return out
def look(d): return np.array([d.get((t,o),0.0) for t,o in zip(P.opponent_team,P.ord)])
# prior weights k are in units of the stat itself (about four games of a position group)
PG={'RUSH':(['RB'],350),'CAR':(['RB'],90),'RR':(['RB'],450),'PASS':(['QB'],900),'ATT':(['QB'],130),'CMP':(['QB'],85),'PTD':(['QB'],8),'INT':(['QB'],5)}
for s,(ps,k) in PG.items(): P['pos_'+s]=look(allowed(s,ps,k))
for s,k in (('RECY',520),('REC',45),('TGT',65),('TD',7)):
    P['pos_'+s]=0.0
    for q,f in (('WR',1.0),('TE',.35),('RB',.3)):
        v=look(allowed(s,[q],k*f)); m=(P.pos==q).values; P.loc[m,'pos_'+s]=v[m]
P['pos_RUSH_all']=look(allowed('RUSH',['RB','QB','WR'],420)); P['all_RECY']=look(allowed('RECY',['WR','TE','RB'],850)); P['all_TD']=look(allowed('TD',['WR','TE','RB'],9))
P.to_pickle('p1.pkl'); print(P.shape); print(P[P.season==2026][['pos_RUSH','pos_RECY','pos_REC','pos_PASS','pos_TD']].describe().round(3).to_string())
