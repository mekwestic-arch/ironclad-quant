"""What do teammates missing tonight, and teammates who are back, do to a player's numbers? Fitted on 2023-24 to 2025-26, checked on this season.
For every teammate q in the rotation: share = how much of the player's own recent (memory-weighted) games q played in."""
import gzip,json,numpy as np,pandas as pd,sys
from collections import defaultdict; from datetime import datetime
C='/home/claude/combo/d/'; Y={'PTS':'pts','REB':'reb','AST':'ast','3PM':'tpm'}; D=.93; rows=[]
def ew(a): w=D**np.arange(len(a)); return float((a*w).sum()/w.sum())
for SE in (2023,2024,2025,2026):
    G=sorted((json.loads(l) for l in gzip.open(C+('espn.jsonl.gz' if SE==2026 else f's{SE}.jsonl.gz'))),key=lambda g:(g['date'],g['start'])); P=defaultdict(list); team={}; pend=[]; cur=None; TG=defaultdict(list); left=defaultdict(set)
    for g in G:
        if g['date']!=cur:
            for f in pend: P[f[0]].append(f[1]); team[f[0]]=f[1]['t']; left[f[1]['t']].add(f[0])
            pend=[]; cur=g['date']
        side={t['ab']:{} for t in g['teams']}; why={t['ab']:{} for t in g['teams']}; ab=list(side)
        for b in g['box']:
            N=b['names']
            for pid,name,pos,s0,dn,s in b['ath']:
                if dn or not s or not s[0].isdigit() or int(s[0])==0: why[b['ab']][pid]=str(dn or ''); continue
                v=dict(zip(N,s)); side[b['ab']][pid]=dict(gid=g['id'],t=b['ab'],min=int(v['MIN']),pts=int(v['PTS']),reb=int(v['REB']),ast=int(v['AST']),tpm=int(v['3PT'].split('-')[0]),pg='G' if 'G' in pos else 'C' if 'C' in pos else 'F')
        U={}
        def usual(p):
            if p in U: return U[p]
            z=[q for q in reversed(P[p]) if q['min']>=8]; U[p]=None if len(z)<5 else dict(n=len(z),min=ew(np.array([q['min'] for q in z],float)),**{k:ew(np.array([q[c] for q in z],float)) for k,c in Y.items()}); return U[p]
        for i,t in enumerate(ab):
            rot=[q for q,tt in team.items() if tt==t and usual(q) and usual(q)['min']>=15]; act=side[t]; outs=[q for q in rot if q not in act and 'COACH' not in why[t].get(q,'').upper()]; last4=[x for x in TG[t][-4:]]
            for p,r in act.items():
                u=usual(p)
                if not u or u['min']<12 or r['min']<1: continue
                z=[q for q in reversed(P[p]) if q['min']>=8]; w=D**np.arange(len(z)); w/=w.sum(); gid=[q['gid'] if q['t']==t else None for q in z]; o=dict(S=SE,D=cur,gid=g['id'],pid=p,t=t,o=ab[1-i],pg=r['pg'],n=u['n'],um=u['min'],min=r['min'],**{'u'+k:u[k] for k in Y},**{'y'+k:r[c] for k,c in Y.items()})
                F=dict.fromkeys(Y,0.); Bk=dict.fromkeys(Y,0.); O=dict.fromkeys(Y,0.); L=dict.fromkeys(Y,0.)
                for q in rot:
                    if q==p: continue
                    had={x['gid'] for x in P[q]}; share=float(sum(wi for wi,gi in zip(w,gid) if gi in had)); uq=usual(q); rs=np.mean([x in had for x in last4]) if last4 else 1.
                    for k in Y:
                        if q in outs: F[k]+=uq[k]*share; O[k]+=uq[k]; L[k]+=uq[k]*rs
                        elif q in act or 'COACH' in why[t].get(q,'').upper(): Bk[k]+=uq[k]*(1-share)
                G2=dict.fromkeys(Y,0.); mine=set(x for x in gid if x)
                for q in left[t]:
                    if q==p or team.get(q)==t: continue
                    uq=usual(q)
                    if not uq or uq['min']<15: continue
                    had={x['gid'] for x in P[q] if x['t']==t}; share=float(sum(wi for wi,gi in zip(w,gid) if gi in had))
                    for k in Y: G2[k]+=uq[k]*share
                for k in Y: o['f'+k]=F[k]; o['b'+k]=Bk[k]; o['o'+k]=O[k]; o['l'+k]=L[k]; o['g'+k]=G2[k]
                rows.append(o)
        for t in ab:
            for p,r in side[t].items(): pend.append((p,r))
            TG[t].append(g['id'])
    print(SE,len(rows),flush=True)
X=pd.DataFrame(rows); X.to_pickle('/home/claude/llm/nba/health2.pkl')
