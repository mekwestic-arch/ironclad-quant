"""Mid-game: how much does what he has so far change what's left? Fitted at the end of each quarter, 2020-2026."""
import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
B=pd.read_pickle('pbp.pkl'); P=pd.read_pickle('p4.pkl'); P=P[P.season>=2020]; B=B[(B.season>=2020)&(B.qtr<=4)]
g=pd.read_pickle('games.pkl').set_index('game_id')
# margin at the end of each quarter from win probability is not enough; rebuild from scoring is overkill, so use wp of the offense
def cum(ids,val): x=B.dropna(subset=[ids]).copy(); x['v']=val(x); return x.pivot_table(index=['game_id',ids],columns='qtr',values='v',aggfunc='sum',fill_value=0).rename_axis(['game_id','player_id'])
C={'RECY':(cum('receiver_player_id',lambda x:x.receiving_yards.fillna(0)),['WR','TE','RB'],12),'REC':(cum('receiver_player_id',lambda x:(x.complete_pass==1).astype(float)),['WR','TE','RB'],1.2),'RUSH':(cum('rusher_player_id',lambda x:x.rushing_yards.fillna(0)),['RB'],15),'CAR':(cum('rusher_player_id',lambda x:(x.rush_attempt==1).astype(float)),['RB'],5),'PASS':(cum('passer_player_id',lambda x:x.passing_yards.fillna(0)),['QB'],150)}
wp=B.dropna(subset=['wp','posteam']).copy(); wp=wp.groupby(['game_id','posteam','qtr']).wp.last()
for s,(c,ps,lo) in C.items():
    d=P[P.pos.isin(ps)&(P['u_'+s]>=lo)&(P['n_'+s]>1.2)&(P.offense_pct>=.2)][['game_id','player_id','team','u_'+s]].rename(columns={'u_'+s:'u'}).merge(c.reset_index(),on=['game_id','player_id'],how='left').fillna(0)
    share=np.array([d[q].sum() for q in (1,2,3,4)]); share=share/share.sum(); k=d[[1,2,3,4]].values.sum()/d.u.sum(); print(f'{s}: share of the total by quarter {share.round(3)}  bias x{k:.2f}')
    for q in (1,2,3):
        has=d[list(range(1,q+1))].sum(axis=1).values; rest=d[list(range(q+1,5))].sum(axis=1).values; pl=share[:q].sum(); lf=1-pl; best=None
        for F in (.3,.5,.75,1,1.5,2,3,5):
            mu=np.maximum((d.u.values*k*F+has)/(F+pl)*lf,.02); m=rest.sum()/mu.sum(); mu=mu*m; dev=2*np.mean(np.where(rest>0,rest*np.log(np.maximum(rest,1e-9)/mu),0)-(rest-mu))
            if best is None or dev<best[0]: best=(dev,F,m,mu)
        dev,F,m,mu=best; r2=(rest-mu)**2; b=pd.qcut(mu,5,duplicates='drop'); t=pd.DataFrame({'mu':mu,'r2':r2}).groupby(b).mean(); B1=np.polyfit(np.log(t.mu),.5*np.log(t.r2),1)
        w=np.array([wp.get((a,b_,q),np.nan) for a,b_ in zip(d.game_id,d.team)]); eff=[round(rest[(w>=x)&(w<y)].sum()/mu[(w>=x)&(w<y)].sum(),2) for x,y in ((0,.05),(.05,.2),(.2,.8),(.8,.95),(.95,1.01))]
        print(f'   after Q{q}: faith {F}  scale {m:.2f}  sd of the rest = {np.exp(B1[1]):.2f}*mu^{B1[0]:.2f}  | by win chance (<5,5-20,20-80,80-95,>95%): {eff}')
