"""Teammates missing and coming back, and quarterback changes. For each team game: whose usual targets and carries are gone."""
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
P=pd.read_pickle('p1.pkl'); P=P.sort_values(['ord','team']).reset_index(drop=True)
tg=P[['team','ord','season']].drop_duplicates().sort_values(['team','ord']); hist={t:list(x.ord) for t,x in tg.groupby('team')}
last={}; res={}; cur={}
by={k:v for k,v in P.groupby(['ord','team'])}
D=.5**(1/6)
def after(row,s,cur_u,cur_n):   # his usual after this game
    return None
# usual AFTER his latest game = what u_ would be in the next game: recompute from sequences
from usual import usual,S
Q=P.sort_values(['player_id','ord']).reset_index(drop=True)
import usual as U
nxt={}
for s,(h,c) in {'TGT':(6,.4),'CAR':(3.5,.4),'PASS':(5,.4),'ATT':(5,.4)}.items():
    d=.5**(1/h); y=Q[S[s]].values.astype(float); pid=Q.player_id.values; se=Q.season.values; o=Q.ord.values; num=den=0
    for i in range(len(Q)):
        if i==0 or pid[i]!=pid[i-1]: num=den=0.0
        elif se[i]!=se[i-1]: k=c**(se[i]-se[i-1]); num*=k; den*=k
        num=num*d+y[i]; den=den*d+1; nxt.setdefault((pid[i],o[i]),{})[s]=num/den
lastseen={}; rows={}
for o in sorted(P.ord.unique()):
    for t in [t for (oo,t) in by if oo==o]:
        x=by[(o,t)]; h=[z for z in hist[t] if z<o]; rec=set(h[-4:]); here=set(x.player_id)
        roster={p:v for p,v in lastseen.items() if v[0]==t and v[1] in rec}
        miss=[(p,nxt[(p,v[1])],v[2]) for p,v in roster.items() if p not in here]
        T=sum(nxt[(p,lastseen[p][1])]['TGT'] for p in here if p in lastseen)+sum(m[1]['TGT'] for m in miss); C=sum(nxt[(p,lastseen[p][1])]['CAR'] for p in here if p in lastseen)+sum(m[1]['CAR'] for m in miss)
        # fraction of recent team games each missing man played (someone already gone for weeks is mostly priced into everyone's usual)
        L3=h[-3:]; f=lambda p: np.mean([1.0 if (p,z) in nxt else 0.0 for z in L3]) if L3 else 0
        vt=sum(m[1]['TGT']*f(m[0]) for m in miss)/max(T,1); vc=sum(m[1]['CAR']*f(m[0]) for m in miss if m[2]=='RB')/max(C,1)
        bt=sum(nxt[(p,lastseen[p][1])]['TGT']*(1-f(p)) for p in here if p in lastseen and lastseen[p][0]==t)/max(T,1); bc=sum(nxt[(p,lastseen[p][1])]['CAR']*(1-f(p)) for p in here if p in lastseen and lastseen[p][0]==t and lastseen[p][2]=='RB')/max(C,1)
        # quarterback: today's main passer against whoever threw most of the last four games' passes
        q=x[x.pos=='QB']; ql=np.nan
        if len(q):
            m=q.loc[q.attempts.idxmax()]; 
            rows_q=[by[(z,t)] for z in h[-4:] if (z,t) in by]; 
            if rows_q:
                w=pd.concat(rows_q); w=w[w.pos=='QB']; ypa_team=(w.passing_yards.sum()+7*60)/(w.attempts.sum()+60)
                pr=P[(P.player_id==m.player_id)&(P.ord<o)].tail(16); ypa_me=(pr.passing_yards.sum()+6.2*100)/(pr.attempts.sum()+100); ql=np.log(ypa_me/ypa_team); same=float((w[w.player_id==m.player_id].attempts.sum())/max(w.attempts.sum(),1))
            else: same=1.0
        else: same=np.nan
        rows[(t,o)]=(vt,vc,bt,bc,ql,same)
        for p,po in zip(x.player_id,x.pos): lastseen[p]=(t,o,po)
R=pd.DataFrame([(t,o,*v) for (t,o),v in rows.items()],columns=['team','ord','vt','vc','bt','bc','qbq','qbsame']); P=P.merge(R,on=['team','ord'],how='left'); P.to_pickle('p2.pkl'); print(R[R.ord>202600].describe().round(3).to_string())
