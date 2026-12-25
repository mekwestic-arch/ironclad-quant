"""How to turn past games into 'what he usually gets'. Tries memory lengths; error is on the next game only."""
import pandas as pd, numpy as np
P=pd.read_pickle('players.pkl'); P=P[P.pos.notna()&(P.offense_snaps.fillna(0)>0)].copy()
P['ord']=P.season*100+P.week; P=P.sort_values(['player_id','ord']).reset_index(drop=True)
P['rr']=P.rushing_yards+P.receiving_yards; P['pr']=P.passing_yards+P.rushing_yards
S={'PASS':'passing_yards','ATT':'attempts','CMP':'completions','PTD':'passing_tds','INT':'passing_interceptions','RUSH':'rushing_yards','CAR':'carries','RECY':'receiving_yards','REC':'receptions','TGT':'targets','RR':'rr','PR':'pr','TD':'td','SNAP':'offense_pct'}
pid=P.player_id.values; sea=P.season.values; new=np.r_[True,pid[1:]!=pid[:-1]]
def usual(y,H,c):
    """recency weights: half as much every H games; games from an earlier season count c times as much per season"""
    d=0.5**(1/H); n=len(y); u=np.full(n,np.nan); w=np.zeros(n); num=den=0.0
    for i in range(n):
        if new[i]: num=den=0.0
        elif sea[i]!=sea[i-1]: k=c**(sea[i]-sea[i-1]); num*=k; den*=k
        if den>0: u[i]=num/den
        w[i]=den; num=num*d+y[i]; den=den*d+1
    return u,w
if __name__=='__main__':
    from itertools import product
    test={'PASS':(P.pos=='QB'),'RUSH':(P.pos=='RB'),'RECY':P.pos.isin(['WR','TE']),'REC':P.pos.isin(['WR','TE']),'CAR':(P.pos=='RB'),'TGT':P.pos.isin(['WR','TE']),'PTD':(P.pos=='QB'),'TD':P.pos.isin(['RB','WR','TE'])}
    lo={'PASS':120,'RUSH':20,'RECY':20,'REC':2,'CAR':5,'TGT':3,'PTD':.6,'TD':.1}
    for s,m in test.items():
        y=P[S[s]].values.astype(float); base=usual(y,6,.5)[0]; ok=m.values&(base>=lo[s])&(P.season.values>=2021); r=[]
        for H,c in product((3,5,8,12,20),(.15,.4,.8)):
            u=usual(y,H,c)[0]; b=(y[ok]).sum()/u[ok].sum(); mu=np.maximum(u[ok]*b,.02); yy=y[ok]; dev=2*np.mean(np.where(yy>0,yy*np.log(np.maximum(yy,1e-9)/mu),0)-(yy-mu)); r.append((dev,H,c,b))
        r.sort(); print(s,ok.sum(),'best',[f'{d:.4f} H={H} c={c} x{b:.2f}' for d,H,c,b in r[:3]],'worst',f'{r[-1][0]:.4f} H={r[-1][1]} c={r[-1][2]}')
