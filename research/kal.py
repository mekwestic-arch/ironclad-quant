import json,gzip,re,glob,unicodedata,pandas as pd,numpy as np
R='/home/claude/nfl/raw/'; fx={'LA':'LAR','JAC':'JAX','WSH':'WAS','OAK':'LV'}
SER={'KXNFLPASSYDS':'PASS','KXNFLPASSTDS':'PTD','KXNFLPASSCOMP':'CMP','KXNFLPASSATT':'ATT','KXNFLPASSINT':'INT','KXNFLRSHYDS':'RUSH','KXNFLRSHATT':'CAR','KXNFLRECYDS':'RECY','KXNFLREC':'REC','KXNFLRRYDS':'RR','KXNFLTD':'TD','KXNFLANYTD':'TD','KXNFLLONGREC':'LREC','KXNFLLONGRSH':'LRSH'}
nk=lambda n: re.sub(r'[^a-z ]','',unicodedata.normalize('NFKD',n).encode('ascii','ignore').decode().lower().replace('.','').replace('-',' ').replace("'",'')).replace(' jr','').replace(' sr','').replace(' iii','').replace(' ii','').replace(' iv','').strip()
rows=[]
for f in sorted(glob.glob('/home/claude/nfl/prices/[mh]*.jsonl.gz')):
    for m in map(json.loads,gzip.open(f,'rt')):
        c=m.get('c') or [None]*7; q=c[0]; d1=c[4] if len(c)>4 else None; d3=c[2] if len(c)>2 else None
        t=re.match(r'^(.*?): (?:over )?([\d.]+)',m['n'] or ''); 
        if not t: continue
        x=m['x']; k=int(np.floor(float(x))+1) if x is not None else None
        rows.append((m['g'],SER[m['s']],t[1],nk(t[1]),k,1 if m['r']=='yes' else 0 if m['r']=='no' else None,m['v'],*(q[:3] if q else (None,)*3),*(d3[1:3] if d3 else (None,)*2),*(d1[1:3] if d1 else (None,)*2),m['k'].split('-')[2] if len(m['k'].split('-'))>2 else ''))
K=pd.DataFrame(rows,columns=['game_id','s','name','key','k','res','vol','age','bid','ask','bid3','ask3','bid24','ask24','code']); print(K.shape, K.groupby('s').size().to_dict())
g=pd.read_pickle('games.pkl').set_index('game_id'); K['season']=K.game_id.map(g.season); K['week']=K.game_id.map(g.week)
P=pd.read_pickle('p4.pkl'); P['rr']=P.rushing_yards+P.receiving_yards; P['key']=P.player_display_name.map(nk)
al=P[['game_id','player_id','key','team','pos']].drop_duplicates(['game_id','key']); K=K.merge(al,on=['game_id','key'],how='left'); un=K[K.player_id.isna()]; print('unmatched',len(un),un.res.notna().mean() if len(un) else 0); print(un.groupby('name').size().sort_values(ascending=False).head(25).to_dict())
S={'PASS':'passing_yards','ATT':'attempts','CMP':'completions','PTD':'passing_tds','INT':'passing_interceptions','RUSH':'rushing_yards','CAR':'carries','RECY':'receiving_yards','REC':'receptions','RR':'rr','TD':'td'}
L=P[['game_id','player_id']+list(S.values())].melt(['game_id','player_id'],var_name='col',value_name='y'); L['s']=L.col.map({v:k for k,v in S.items()}); K=K.merge(L.drop(columns='col'),on=['game_id','player_id','s'],how='left')
z=K[K.res.notna()&K.y.notna()]; print('kalshi result vs box score agree', ((z.y>=z.k).astype(int)==z.res).mean().round(4), len(z)); print(z.assign(ag=((z.y>=z.k).astype(int)==z.res)).groupby('s').ag.mean().round(3).to_dict())
K['mid']=(K.bid+K.ask)/2; K['wid']=K.ask-K.bid; K.to_pickle('kal.pkl'); q=K[K.mid.notna()&K.res.notna()]; print('quoted at kickoff',len(q),'of',len(K)); print(q.groupby('s').agg(n=('mid','size'),wid=('wid','median'),age=('age','median'),vol=('vol','median')).round(1).to_string())
