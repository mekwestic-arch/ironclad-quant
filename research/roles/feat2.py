import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
R='/home/claude/nfl/raw/'; Y=range(2019,2027); spots=pd.read_pickle('spots.pkl')
ro=pd.concat([pd.read_csv(f'{R}ro_{y}.csv',low_memory=False,usecols=['season','team','gsis_id','position','depth_chart_position','ngs_position','full_name','height','weight','birth_date']) for y in Y]).dropna(subset=['gsis_id']); dp=ro.drop_duplicates(['season','gsis_id'],keep='last'); info={(s,i):(n if isinstance(n,str) else None,d,p) for s,i,n,d,p in zip(dp.season,dp.gsis_id,dp.ngs_position,dp.depth_chart_position,dp.position)}
def spot(s,w,i):
    v=info.get((s,i)); 
    if not v: return None
    n,d,p=v; q=spots.get((s,w,i))
    if n=='SLOT_CB': return 'NB'
    if n=='SAFETY': return 'S'
    if q=='NB': return 'NB'
    if d in('FS','SS','S'): return 'S'
    if q in('LCB','RCB') : return q
    if n=='CB' or d=='CB' or p=='CB': return 'CB'
    if p in('LB','ILB','OLB','MLB','DL','DE','DT') or n in('MLB','OLB','EDGE'): return 'LB'
    return None
B=pd.read_pickle('/home/claude/nfl/study/pbp.pkl'); T=B[(B.receiver_player_id.notna())&(B.pass_attempt==1)&B.air_yards.notna()&B.pass_location.notna()].copy()
T['who']=T.pass_defense_1_player_id.where(T.pass_defense_1_player_id.notna(),T.solo_tackle_1_player_id)
T['sp']=[spot(s,w,i) if isinstance(i,str) else None for s,w,i in zip(T.season,T.week,T.who)]
T['loc']=T.pass_location.str[0]; T.to_pickle('T.pkl')
print(T[T.sp.notna()].groupby('season').sp.value_counts(normalize=True).unstack().round(3).to_string())
print('side of the throw against the corner on it (2025-26)'); x=T[(T.season>=2025)&T.sp.isin(['LCB','RCB','NB'])]; print(pd.crosstab(x.loc[:,'loc'],x.sp,normalize='columns').round(3).to_string())
