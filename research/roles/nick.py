"""Which spot each corner plays, by season and week: outside (left or right) or nickel. From depth charts, and Next Gen Stats' own label where it exists."""
import pandas as pd, numpy as np
R='/home/claude/nfl/raw/'; R2='/home/claude/nfl/raw2/'
spots={}                                              # (season, week, gsis) -> 'NB' | 'LCB' | 'RCB' | 'CB'
g=pd.read_csv(R+'games.csv',usecols=['season','week','gameday','game_type']); wkday=g.groupby(['season','week']).gameday.min()
for y in range(2019,2025):
    d=pd.read_csv(f'{R2}dc_{y}.csv',low_memory=False,usecols=['season','week','gsis_id','depth_team','formation','depth_position']); d=d[(d.formation=='Defense')&d.gsis_id.notna()&d.week.notna()]
    lab=d.depth_position.astype(str).str.strip().str.upper().map({'NB':'NB','NCB':'NB','NKL':'NB','NICKEL':'NB','NICK':'NB','STAR':'NB','LCB':'LCB','RCB':'RCB','CB':'CB','CB1':'CB','CB2':'CB'}); d=d.assign(lab=lab)[lab.notna()]; pri={'NB':0,'LCB':1,'RCB':1,'CB':2}; d['o']=d.lab.map(pri)
    for (w,i),x in d.sort_values('o').groupby(['week','gsis_id']): spots[(y,int(w),i)]=x.lab.iloc[0]
for y in (2025,2026):
    d=pd.read_csv(f'{R2}dc_{y}.csv',low_memory=False,usecols=['dt','team','gsis_id','pos_abb','pos_rank']); d=d[d.pos_abb.isin(['NB','LCB','RCB'])&d.gsis_id.notna()]; d['day']=d.dt.str[:10]; days=np.array(sorted(d.day.unique())); byday=dict(tuple(d.groupby('day')))
    for w in sorted(g[g.season==y].week.unique()):
        k=np.searchsorted(days,wkday[(y,w)],side='right')-1; 
        if k<0: continue
        x=byday[days[k]].drop_duplicates(['gsis_id','pos_abb']).copy(); x['o']=x.pos_rank+x.pos_abb.map({'NB':0.0,'LCB':.1,'RCB':.1}); x=x.sort_values('o')
        for i,z in x.groupby('gsis_id'): spots[(y,int(w),i)]=z.pos_abb.iloc[0]
pd.to_pickle(spots,'spots.pkl'); s=pd.Series(spots); print(s.groupby(level=0).value_counts().unstack().to_string())
