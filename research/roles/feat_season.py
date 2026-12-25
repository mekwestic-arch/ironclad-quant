"""One row per receiver season: where his targets go, who tackles him, his size, cushion. For estimating how often he lines up in the slot."""
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
R='/home/claude/nfl/raw/'; Y=range(2019,2027)
B=pd.read_pickle('/home/claude/nfl/study/pbp.pkl'); T=B[(B.receiver_player_id.notna())&(B.pass_attempt==1)&B.air_yards.notna()&B.pass_location.notna()].copy()
ro=pd.concat([pd.read_csv(f'{R}ro_{y}.csv',low_memory=False,usecols=['season','team','gsis_id','position','depth_chart_position','ngs_position','full_name','height','weight','birth_date','pfr_id']) for y in Y]); ro=ro.dropna(subset=['gsis_id'])
key=ro.drop_duplicates(['season','gsis_id'],keep='last').set_index(['season','gsis_id'])
G=lambda s,i: key.ngs_position.get((s,i)); 
dp=ro.drop_duplicates(['season','gsis_id'],keep='last'); m={(s,i):(n if isinstance(n,str) else None,d,p) for s,i,n,d,p in zip(dp.season,dp.gsis_id,dp.ngs_position,dp.depth_chart_position,dp.position)}
def grp(s,i):
    v=m.get((s,i)); 
    if not v: return None
    n,d,p=v
    if n in('CB','SLOT_CB'): return n
    if n=='SAFETY' or d in('FS','SS','S') : return 'S'
    if d=='CB' or p in('CB',): return 'CB?'
    if p in('LB','ILB','OLB','MLB') or n in('MLB','OLB'): return 'LB'
    return p
T['who']=T.solo_tackle_1_player_id.where(T.solo_tackle_1_player_id.notna(),T.pass_defense_1_player_id)
T['wg']=[grp(s,i) if isinstance(i,str) else None for s,i in zip(T.season,T.who)]
T['d']=np.select([T.air_yards<0,T.air_yards<5,T.air_yards<10,T.air_yards<20],[0,1,2,3],4); T['mid']=(T.pass_location=='middle').astype(int); T['left']=(T.pass_location=='left').astype(int)
g=T.groupby(['season','receiver_player_id']); F=pd.DataFrame({'n':g.size(),'adot':g.air_yards.mean(),'mid':g.mid.mean(),'left':g.left.mean(),'cr':g.complete_pass.mean(),'yac':g.yards_after_catch.mean()})
for k in range(5): F[f'd{k}']=T[T.d==k].groupby(['season','receiver_player_id']).size()/F.n
for k in range(5): F[f'm{k}']=T[(T.d==k)&(T.mid==1)].groupby(['season','receiver_player_id']).size()/F.n
w=T[T.wg.notna()]; gw=w.groupby(['season','receiver_player_id']).size()
for k in ('CB','SLOT_CB','S','LB','CB?'): F['w_'+k]=w[w.wg==k].groupby(['season','receiver_player_id']).size()/gw
F=F.fillna(0).reset_index().rename(columns={'receiver_player_id':'pid'})
F=F.merge(dp[['season','gsis_id','position','ngs_position','full_name','team','height','weight']].rename(columns={'gsis_id':'pid'}),on=['season','pid'],how='left')
N=pd.read_csv(R+'ngs_receiving.csv.gz'); N=N[(N.week==0)&(N.season_type=='REG')][['season','player_gsis_id','avg_cushion','avg_separation','avg_intended_air_yards','avg_yac_above_expectation']].rename(columns={'player_gsis_id':'pid'}); F=F.merge(N,on=['season','pid'],how='left')
prev=dp[['season','gsis_id','ngs_position']].copy(); prev['season']+=1; F=F.merge(prev.rename(columns={'gsis_id':'pid','ngs_position':'prev'}),on=['season','pid'],how='left')
# FTN: screens, reads
fx=[]
for y in range(2023,2027):
    f=pd.read_csv(f'{R}ftn_{y}.csv',low_memory=False,usecols=['nflverse_game_id','nflverse_play_id','is_screen_pass','read_thrown','is_contested_ball','is_catchable_ball','is_drop','is_created_reception','is_motion']); f['season']=y; fx.append(f)
FT=pd.concat(fx); FT.to_pickle('ftn.pkl')
F.to_pickle('F.pkl'); print(F.shape); print(F[(F.season==2023)&(F.position=='WR')&(F.n>40)][['full_name','n','adot','mid','m1','m2','w_CB','w_SLOT_CB','w_S','w_LB','avg_cushion','ngs_position']].sort_values('mid').to_string()[:6000])
