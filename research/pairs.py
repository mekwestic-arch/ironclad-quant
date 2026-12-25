"""How same-game legs move together, measured on real lines (2024-2026): normal-scores correlation of result against line, by pair type."""
import pandas as pd,numpy as np,itertools
from math import sqrt
from scipy.stats import norm
M=pd.read_pickle('main.pkl'); P=pd.read_pickle('p4.pkl'); T=P[['game_id','player_id','team']].drop_duplicates(['game_id','player_id']); M=M.merge(T,on=['game_id','player_id'],how='left')
# also touchdowns from the box
td=P[['game_id','player_id','team','pos','td']].copy(); td['s']='TD'; td['hit']=(td.td>=1).astype(float); td=td[td.player_id.isin(M.player_id)&td.pos.isin(['RB','WR','TE'])&td.game_id.isin(M.game_id)]
D=pd.concat([M[['game_id','player_id','team','pos','s','hit']],td[['game_id','player_id','team','pos','s','hit']]]).dropna(subset=['team','pos']); D=D.drop_duplicates(['game_id','player_id','s'])
base=D.groupby(['pos','s']).hit.mean()
def tet(a,b):                       # tetrachoric from binary pairs
    n=len(a); p,q=a.mean(),b.mean(); r11=(a*b).mean()
    if min(p,q)<=.02 or max(p,q)>=.98: return np.nan
    from scipy.stats import multivariate_normal as mv
    h,k=norm.ppf(p),norm.ppf(q); lo,hi=-.99,.99
    for _ in range(24):
        m=(lo+hi)/2; v=mv.cdf([h,k],mean=[0,0],cov=[[1,m],[m,1]])
        if v<r11: lo=m
        else: hi=m
    return (lo+hi)/2
D=D[D.s.isin(['PASS','PTD','CMP','ATT','INT','PR','RUSH','CAR','RECY','REC','RR','TD'])]; D['k']=D.pos+' '+D.s; g=D.merge(D,on='game_id'); 
same=g[(g.player_id==g.player_id_y) if 'player_id' in g else (g.player_id_x==g.player_id_y)]; 
def table(x,title,minn):
    out=[]
    for (a,b),z in x.groupby(['k_x','k_y']):
        if a>b or len(z)<minn: continue
        r=tet(z.hit_x.values,z.hit_y.values); out.append((a,b,len(z),round(r,2)))
    print(title); [print('  ',*o) for o in sorted(out,key=lambda t:-abs(t[3]) if t[3]==t[3] else 0) if abs(o[3])>=.04]
    return out
s1=table(g[(g.player_id_x==g.player_id_y)&(g.s_x!=g.s_y)],'same player',250)
s2=table(g[(g.team_x==g.team_y)&(g.player_id_x!=g.player_id_y)],'teammates',400)
s3=table(g[(g.team_x!=g.team_y)],'opponents',400)
