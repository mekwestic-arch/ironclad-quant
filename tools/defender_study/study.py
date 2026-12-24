import pandas as pd, numpy as np
from collections import defaultdict, deque
D='/home/claude/matchups/dl/'
c=['game_id','away_team_id','home_team_id','team_id','person_id','name_i','position','matchups_person_id','matchups_name_i','partial_possessions','player_points']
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
r=pd.DataFrame(rows); r.to_pickle('/home/claude/matchups/r.pkl')
print('scorer-games',len(r)); print('busiest defender share',r.topact.mean().round(3),'top1',r.top1.mean().round(3),'top3',r.top3.mean().round(3),'share taken by predicted top',r.shtop.mean().round(3))
r['res']=r.pts-r.exp
def ols(X,y):
    X=np.column_stack([np.ones(len(y))]+X); b,*_=np.linalg.lstsq(X,y,rcond=None); e=y-X@b; V=np.linalg.inv(X.T@X)*(e@e)/(len(y)-X.shape[1]); return b,b/np.sqrt(np.diag(V)),1-(e@e)/((y-y.mean())**2).sum()
print('corr',r[['pred','predtop','orac','team','tall']].corr().round(2))
for cols in (['team'],['tall'],['pred'],['predtop'],['orac'],['tall','team','pred']):
    b,t,R=ols([ (r[k]-r[k].mean())/r[k].std() for k in cols],r.res.values); print(cols,'pts per 1sd',b[1:].round(2),'t',t[1:].round(2),'R2',round(R,4))
for k in ('team','pred','predtop','orac'):
    q=pd.qcut(r[k],5,labels=False); print(k,'residual points by fifth (tough->soft)',r.groupby(q).res.mean().round(2).tolist(),'se',round(r.res.std()/np.sqrt(len(r)/5),2))
