import pandas as pd, numpy as np
from collections import defaultdict, deque
D='/home/claude/matchups/dl/'
c=['game_id','away_team_id','home_team_id','team_id','person_id','name_i','position','first_name','matchups_first_name','matchups_family_name','matchups_person_id','matchups_name_i','partial_possessions','player_points']
df=pd.concat([pd.read_csv(D+f'matchups_{y}.csv',usecols=c) for y in (2024,2025)])
df['s']=(df.game_id//100000)%100; df=df.sort_values('game_id',kind='stable')
print(df.groupby('s').game_id.nunique())
df['opp']=np.where(df.team_id==df.home_team_id,df.away_team_id,df.home_team_id)
sc=defaultdict(lambda:[0.,0.,0.,0]) # scorer: pts,poss (decayed), ewma games
pg=defaultdict(lambda:[0.,0.])  # season ppg decayed: ptsum,wsum
dr=defaultdict(lambda:[0.,0.])  # defender resid, poss
tp=defaultdict(lambda:[0.,0.]); posc=defaultdict(lambda:defaultdict(int))
slot=defaultdict(lambda:defaultdict(lambda:[0.,0.])) # (def,slot)->share sums ; keyed defender->(slotkind)
h2h=defaultdict(float)
rows=[]; LG=1.0; cur=None
for (gid,tid),g in df.groupby(['game_id','team_id'],sort=True):
    s=g.s.iloc[0]
    if s!=cur: cur=s; tp.clear(); [v.__setitem__(0,v[0]*.5) or v.__setitem__(1,v[1]*.5) for v in pg.values()]
    opp=g.opp.iloc[0]
    tot=g.groupby('person_id').agg(p=('partial_possessions','sum'),pts=('player_points','sum'),pos=('position','first'),nm=('name_i','first'))
    active=g.groupby('matchups_person_id').partial_possessions.sum()
    def ppp(i): a=sc[i]; return (a[0]+LG*.21*300)/(a[1]+300)
    def avg(i): a=pg[i]; return a[0]/a[1] if a[1]>=3 else np.nan
    av={i:avg(i) for i in tot.index}
    rank={i:r for r,i in enumerate(sorted(tot.index,key=lambda i:-(av[i] if av[i]==av[i] else 0)))}
    P={}
    for i in tot.index:
        if isinstance(tot.pos[i],str): posc[i][tot.pos[i]]+=1
        P[i]=max(posc[i],key=posc[i].get) if posc[i] else 'B'
    sl=lambda i:(P[i],min(rank[i],3))
    for i in tot.index:
        if s==25 and gid>22500200 and av[i]==av[i] and av[i]>=16 and tot.p[i]>=25:
            m=g[g.person_id==i].set_index('matchups_person_id').partial_possessions; act=(m/m.sum())
            # predicted share: past share this defender took of that slot, backing off to position
            e={}
            for d in active.index:
                a=slot[d][sl(i)]; b=slot[d][P[i]]; bb=(b[0]+.12*2)/(b[1]+2)
                e[d]=(a[0]+bb*3)/(a[1]+3)
            z=sum(e.values()); e={d:v/z for d,v in e.items()}
            R=lambda d: dr[d][0]/(dr[d][1]+800)
            top=max(e,key=e.get); real=act.idxmax()
            order=sorted(e,key=lambda d:-e[d])
            t=tp[(opp,P[i])]; T=tp[(opp,'all')]
            rows.append(dict(i=tot.nm[i],pos=P[i],pts=tot.pts[i],exp=av[i],poss=tot.p[i],topact=act.max(),top1=top==real,top3=real in order[:3],shtop=act.get(top,0),
              pred=sum(e[d]*R(d) for d in e),predtop=R(top),orac=sum(act[d]*R(d) for d in act.index),team=t[0]/(t[1]+600),tall=T[0]/(T[1]+3000)))
    # update
    off=dict(zip(tot.index,[ppp(i) for i in tot.index]))
    for i,d,p,q in zip(g.person_id,g.matchups_person_id,g.partial_possessions,g.player_points):
        r=q-off[i]*p; a=dr[d]; a[0]+=r; a[1]+=p
        for k in ((opp,P[i]),(opp,'all')): tp[k][0]+=r; tp[k][1]+=p
    for d in active.index: dr[d][0]*=.99; dr[d][1]*=.99
    piv=g.groupby(['person_id','matchups_person_id']).partial_possessions.sum()
    for i in tot.index:
        if tot.p[i]<15: continue
        for d in active.index:
            sh=piv.get((i,d),0.)/tot.p[i]
            for k in (sl(i),P[i]):
                a=slot[d][k]; a[0]=a[0]*.95+sh; a[1]=a[1]*.95+1
    for i in tot.index:
        a=sc[i]; a[0]=a[0]*.97+tot.pts[i]; a[1]=a[1]*.97+tot.p[i]
        if tot.p[i]>=15: b=pg[i]; b[0]=b[0]*.93+tot.pts[i]; b[1]=b[1]*.93+1

import json
nm=df.groupby('matchups_person_id')[['matchups_first_name','matchups_family_name']].last()
out={}; thr=-0.043
for d in dr:
    if dr[d][1]<400: continue
    v=[]
    for p in 'GFC':
        b=slot[d][p]; bb=(b[0]+.12*2)/(b[1]+2)
        for k in range(4):
            a=slot[d][(p,k)]; v.append(round(1000*(a[0]+bb*3)/(a[1]+3)))
    f,l=nm.loc[d]; f='' if not isinstance(f,str) else f; l='' if not isinstance(l,str) else l
    out[(f+' '+l).strip()]=[round(100*dr[d][0]/(dr[d][1]+800),1)]+v
o={'v':1,'source':'NBA matchup tracking 2024-25 and 2025-26, via github.com/shufinskiy/nba_data (Apache-2.0)','tough':-4.3,'players':out}
json.dump(o,open('/home/claude/matchups/job/defenders.json','w'),ensure_ascii=False,separators=(',',':'))
s=sorted(out.items(),key=lambda x:x[1][0]); print(len(out),[(n,v[0]) for n,v in s[:25]],[(n,v[0]) for n,v in s[-10:]],sum(v[0]<=-4.3 for v in out.values())); print(out.get('Luguentz Dort'),out.get('Draymond Green'))
