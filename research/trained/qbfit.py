"""How should a quarterback's partial games count in his usual numbers? Judged on every regular-season START (from the league schedule, known before kickoff)."""
import numpy as np,pandas as pd,glob,warnings; warnings.filterwarnings('ignore')
P=pd.read_pickle('/home/claude/nfl/role/r6.pkl').sort_values(['player_id','ord']).reset_index(drop=True); g=pd.read_csv(glob.glob('/home/claude/nfl/raw/games.csv*')[0],low_memory=False); st=set(zip(g.game_id,g.home_qb_id))|set(zip(g.game_id,g.away_qb_id))
Q=P[P.pos=='QB'].copy(); Q['start']=[(a,b) in st for a,b in zip(Q.game_id,Q.player_id)]; Q['sp']=Q.offense_pct.fillna(0); Q['ta']=Q.groupby(['game_id','team']).attempts.transform('sum'); Q['ash']=np.where(Q.ta>0,Q.attempts/Q.ta,0); print(len(Q),'quarterback games',int(Q.start.sum()),'starts; snaps missing',(Q.sp==0).mean().round(3),'| starts finished under 70% of snaps',(Q.sp[Q.start]<.7).mean().round(3)); Q=Q.sort_values(['player_id','ord']).reset_index(drop=True)
M={'PASS':('passing_yards',5,.4),'ATT':('attempts',5,.4),'CMP':('completions',5,.4),'PTD':('passing_tds',12,.8),'INT':('passing_interceptions',12,.8),'RUSH':('rushing_yards',5,.4),'CAR':('carries',5 if False else 3.5,.4)}
pid=Q.player_id.values; sea=Q.season.values; sh=np.where(Q.sp>0,Q.sp,Q.ash); 
def usual(y,w,H,c,adv=None):
    d=.5**(1/H); out=np.full(len(y),np.nan); n=np.zeros(len(y)); a=b=0.
    for i in range(len(y)):
        if i==0 or pid[i]!=pid[i-1]: a=b=0.
        elif sea[i]!=sea[i-1]: k=c**(sea[i]-sea[i-1]); a*=k; b*=k
        if b>0: out[i]=a/b; n[i]=b
        dd=d if adv is None else d**adv[i]; a=a*dd+w[i]*y[i]; b=b*dd+w[i]
    return out,n
V={'today':(lambda y:(y,np.ones(len(y)),None))}
for t in (.5,.6,.7,.8): V[f'leave out under {int(100*t)}% of snaps']=(lambda y,t=t:(y,np.where(sh>=t,1.,.02),None))
V['leave out under 70%, by share of throws']=lambda y:(y,np.where(Q.ash.values>=.7,1.,.02),None)
V['weight by share squared']=lambda y:(y,np.clip(sh,.05,1)**2,None)
V['scale up to a full game, weight by share']=lambda y:(y/np.clip(sh,.25,1),np.clip(sh,.05,1)**1.5,None)
V['under 40% out, the rest scaled up']=lambda y:(np.where(sh>=.4,y/np.clip(sh,.4,1),y),np.where(sh>=.4,sh,.02),None)
V['under 70% out, clock stands still']=lambda y:(y,np.where(sh>=.7,1.,.02),np.where(sh>=.7,1.,.1))
for s,(c,H,k) in M.items():
    y=Q[c].clip(lower=0).fillna(0).values.astype(float); base,n0=usual(*V['today'](y)[:2],H,k); o=[]
    for nm,f in V.items():
        yy,w,adv=f(y); u,n=usual(yy,w,H,k,adv); r=[]
        for a,b in ((2020,2023),(2024,2025),(2026,2026)):
            m=Q.start.values&(sea>=a)&(sea<=b)&np.isfinite(u)&np.isfinite(base)&(n0>0); sc=max(y[m].mean(),.2); e0=(y[m]-base[m])**2; e=(y[m]-u[m])**2; gd=pd.Series(e0-e).groupby(Q.ord.values[m]).sum(); r.append(f"{100*(1-e.mean()/e0.mean()):+5.1f}% (t {gd.sum()/max(np.sqrt((gd**2).sum()),1e-9):4.1f}) off by {(u[m].mean()/y[m].mean()-1)*100:+4.0f}%")
        o.append(f'   {nm:42s}'+' | '.join(r))
    print(s,'starts',[int((Q.start.values&(sea>=a)&(sea<=b)).sum()) for a,b in ((2020,2023),(2024,2025),(2026,2026))]); print('\n'.join(o))
