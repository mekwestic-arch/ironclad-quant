import pandas as pd, numpy as np
from collections import defaultdict
D='/home/claude/matchups/dl/'
m=pd.concat([pd.read_csv(D+f'matchups_{y}.csv',usecols=['game_id','away_team_id','home_team_id','team_id','person_id','name_i','position','partial_possessions','player_points','matchup_assists']) for y in (2024,2025)])
g=m.groupby(['game_id','team_id','person_id']).agg(p=('partial_possessions','sum'),pts=('player_points','sum'),ast=('matchup_assists','sum'),pos=('position','first'),nm=('name_i','first'),h=('home_team_id','first'),a=('away_team_id','first')).reset_index()
g['opp']=np.where(g.team_id==g.h,g.a,g.h)
s=pd.concat([pd.read_csv(D+f'shotdetail_{y}.csv',usecols=['GAME_ID','PLAYER_ID','ACTION_TYPE','SHOT_ZONE_BASIC','GAME_DATE']) for y in (2024,2025)])
z=s.SHOT_ZONE_BASIC; a=s.ACTION_TYPE.str.lower()
F=pd.DataFrame({'ra':z=='Restricted Area','paint':z.str.startswith('In The'),'mid':z=='Mid-Range','c3':z.str.contains('Corner'),'ab3':z.str.startswith('Above'),
 'drive':a.str.contains('driving'),'cut':a.str.contains('cutting|alley|dunk')&~a.str.contains('driving'),'put':a.str.contains('putback|tip'),'pull':a.str.contains('pullup|step back'),'post':a.str.contains('hook|turnaround|fadeaway')}).astype(float)
F['fga']=1.; cols=list(F.columns); F['game_id']=s.GAME_ID; F['person_id']=s.PLAYER_ID; F['d']=s.GAME_DATE
sh=F.groupby(['game_id','person_id'])[cols].sum().reset_index(); dt=F.groupby('game_id').d.first()
g=g.merge(sh,on=['game_id','person_id'],how='left').fillna({c:0 for c in cols}); g['d']=g.game_id.map(dt); g['season']=(g.game_id//100000)%100
g=g[g.p>=12].sort_values(['d','game_id'],kind='stable').reset_index(drop=True)
# prior style profile + prior averages
feat=np.full((len(g),len(cols)+2),np.nan); ex=np.full(len(g),np.nan); n0=np.zeros(len(g)); st={}
X=g[cols].values
for k,(i,pt,po,se,asv) in enumerate(zip(g.person_id,g.pts,g.p,g.season,g.ast)):
    t=st.get(i)
    if t is None: t=st[i]=dict(c=np.zeros(len(cols)),p=0.,a=0.,e=0.,w=0.,s=se,n=0)
    if t['s']!=se: t['e']*=.5; t['w']*=.5; t['s']=se
    if t['n']>=8:
        c=t['c']; f=max(c[-1],1); feat[k,:10]=c[:10]/f; feat[k,10]=c[-1]/t['p']; feat[k,11]=t['a']/t['p']; ex[k]=t['e']/t['w']; n0[k]=t['n']; feat[k,12]=ex[k]/30
    t['c']=t['c']*.97+X[k]; t['p']=t['p']*.97+po; t['a']=t['a']*.97+asv; t['e']=t['e']*.93+pt; t['w']=t['w']*.93+1; t['n']+=1
g['ex']=ex; g['res']=(g.pts-g.ex)/np.sqrt(g.ex.clip(lower=4)); g['pos']=g.groupby('person_id').pos.transform(lambda x:x.dropna().mode().iloc[0] if x.notna().any() else 'B')
ok=~np.isnan(feat).any(1)&g.res.notna().values; g=g[ok].reset_index(drop=True); feat=feat[ok]
Z=(feat-feat.mean(0))/feat.std(0)
# season-centered & recency league drift removed
g['res']-=g.groupby('season').res.transform('mean')
R=g.res.values; Dd=pd.to_datetime(g.d.astype(str)).values.astype('datetime64[D]').astype(int); O=g.opp.values; S=g.season.values; P=g.pos.values; I=g.person_id.values; ID=g.game_id.values
out=[]
idx=defaultdict(list)
for k in range(len(g)): idx[(O[k],S[k])].append(k)
idx={k:np.array(v) for k,v in idx.items()}; al=defaultdict(list)
for k in range(len(g)): al[(I[k],O[k])].append(k)
def sm(w,r,K): return (w@r)/(w.sum()+K)
for k in range(len(g)):
    if S[k]!=25: continue
    j=idx[(O[k],25)]; j=j[Dd[j]<Dd[k]]
    if len(j)<100: continue
    d2=((Z[j]-Z[k])**2).mean(1); r=R[j]; oth=I[j]!=I[k]
    o={'all':sm(np.ones(len(j)),r,60),'pos':sm((P[j]==P[k])*1.,r,25)}
    for bw in (.25,.5): o[f'style{bw}']=sm(np.exp(-d2/bw)*oth,r,12)
    top=np.argsort(d2+(~oth)*99)[:25]; o['near25']=r[top].sum()/(35)
    h=[q for q in al[(I[k],O[k])] if Dd[q]<Dd[k]]; o['h2h']=R[h].sum()/(len(h)+3); o['nh']=len(h); o['h2hraw']=R[h].mean() if h else np.nan
    o.update(res=R[k],pts=g.pts[k],ex=g.ex[k],nm=g.nm[k],pos_=P[k]); out.append(o)
o=pd.DataFrame(out); o.to_pickle('/home/claude/matchups/style.pkl')
def ols(c,q):
    X=np.column_stack([np.ones(len(q))]+[(q[x]-q[x].mean())/q[x].std() for x in c]); y=q.res.values; b=np.linalg.lstsq(X,y,rcond=None)[0]; e=y-X@b; V=np.linalg.inv(X.T@X)*(e@e)/(len(y)-X.shape[1]); return b[1:].round(4),(b/np.sqrt(np.diag(V)))[1:].round(2),round(1-(e@e)/((y-y.mean())**2).sum(),5)
for nm,q in (('ppg8+',o[o.ex>=8]),('ppg14.5+',o[o.ex>=14.5]),('forwards 8+',o[(o.ex>=8)&(o.pos_=='F')])):
    print('\n',nm,len(q))
    for c in (['all'],['pos'],['style0.25'],['style0.5'],['near25'],['h2h'],['all','style0.5'],['all','near25'],['all','pos','near25','h2h']): print(c,*ols(c,q))
    for c in ('all','pos','style0.5','near25'):
        t=pd.qcut(q[c],10,labels=False); f=lambda w:(round((w.pts-w.ex).mean()-(q.pts-q.ex).mean(),2),round((w.pts-w.ex).std()/len(w)**.5,2)); print(c,'toughest10%',f(q[t==0]),'softest10%',f(q[t==9]))
    h=q[(q.nh>=2)]; hi=h[h.h2hraw>=h.h2hraw.quantile(.9)]; lo=h[h.h2hraw<=h.h2hraw.quantile(.1)]; f=lambda w:(len(w),round((w.pts-w.ex).mean()-(h.pts-h.ex).mean(),2),round((w.pts-w.ex).std()/len(w)**.5,2)); print('owned them before (2+ games)',f(hi),'struggled',f(lo))
last=g[g.season==25].groupby('person_id').tail(1); i=last.index[last.nm=='A. Gordon']; 
for a0 in i:
    d2=((Z[last.index]-Z[a0])**2).mean(1); q=np.argsort(d2)[:15]; print('most like Gordon:',last.nm.values[q].tolist())
