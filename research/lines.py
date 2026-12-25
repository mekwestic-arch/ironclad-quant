import json,gzip,pandas as pd,numpy as np,collections
R='/home/claude/nfl/raw/'
ro=pd.concat([pd.read_csv(f'{R}ro_{y}.csv',low_memory=False,usecols=['season','gsis_id','espn_id','full_name','team']) for y in range(2019,2027)]).dropna(subset=['gsis_id','espn_id']); e2g={str(int(float(e))):g for g,e in zip(ro.gsis_id,ro.espn_id)}
pl=pd.read_csv(R+'players.csv',low_memory=False)
if 'espn_id' in pl: e2g.update({str(int(float(e))):g for g,e in zip(pl.gsis_id,pl.espn_id) if pd.notna(e) and pd.notna(g) and str(int(float(e))) not in e2g})
T={'Total Passing Yards':'PASS','Total Rushing Yards':'RUSH','Total Receiving Yards':'RECY','Total Receptions':'REC','Total Rushing Plus Receiving Yards':'RR','Total Passing Plus Rushing Yards':'PR','Total Pass Completions':'CMP','Total Passing Attempts':'ATT','Total Carries':'CAR','Total Passing Touchdowns':'PTD','Total Passing Interceptions':'INT','Longest Reception':'LREC','Longest Rush':'LRSH','Longest Passing Completion':'LCMP','Total Kicking Points':'KP','Total Tackles Plus Assists':'T+A','Total Sacks':'SCK'}
rows=[]; miss=collections.Counter()
for y in (2024,2025,2026):
    for g in map(json.loads,gzip.open(f'/home/claude/nfl/prices/e{y}.jsonl.gz','rt')):
        by=collections.defaultdict(list)
        for a,t,c,o,co,cu,oo,ou,am,up in g['props']:
            if t in T and c is not None: by[(a,T[t])].append((c,o,co,cu,oo,ou,am,up))
        for (a,s),v in by.items():
            h=[x for x in v if x[0]%1==.5]                       # half-point lines are the two-sided ones
            if not h: continue
            if a not in e2g: miss[a]+=1; continue
            for x in h: rows.append((y,g['gid'],e2g[a],s,*x,len(set(z[0] for z in h))))
D=pd.DataFrame(rows,columns=['season','game_id','player_id','s','close','open','co','cu','oo','ou','am','up','nl']); print(D.shape,'unmatched ids',len(miss)); print(D.groupby(['season','s']).size().unstack(0).fillna(0).astype(int).to_string()); print('priced over',D.groupby('season').co.apply(lambda x:x.notna().mean()).to_dict(),'under',D.groupby('season').cu.apply(lambda x:x.notna().mean()).to_dict(),'lines per prop',D.groupby('season').nl.value_counts().unstack(0).head(6).to_string()); D.to_pickle('lines.pkl')
