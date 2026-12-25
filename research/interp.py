import pandas as pd,numpy as np
K=pd.read_pickle('kal.pkl'); q=K[K.mid.notna()&(K.wid<=8)].copy(); q['p']=(q.mid/100).clip(.004,.996); L=lambda p: np.log(p/(1-p)); E=lambda x:1/(1+np.exp(-x))
for s in ('PASS','PTD','CMP','ATT','INT','RUSH','CAR','RECY','REC','R+R','RR','TD','LREC','LRSH'):
    x=q[q.s==s]; 
    if not len(x): continue
    ks=x.k.value_counts().head(14); gaps=[]; err=[]; errg=[]
    for _,g in x.sort_values('k').groupby(['game_id','key']):
        k=g.k.values; p=g.p.values; gaps+=list(np.diff(k))
        for i in range(1,len(k)-1):
            if .08<p[i]<.92: w=(k[i]-k[i-1])/(k[i+1]-k[i-1]); err.append(E(L(p[i-1])*(1-w)+L(p[i+1])*w)-p[i]); lk=np.log(k); w2=(lk[i]-lk[i-1])/(lk[i+1]-lk[i-1]); errg.append(E(L(p[i-1])*(1-w2)+L(p[i+1])*w2)-p[i])
    print(f"{s:5s} strikes {sorted(ks.index.tolist())} gap {pd.Series(gaps).value_counts().head(3).to_dict()}  per player {x.groupby(['game_id','key']).size().median():.0f}  | fill-in error: straight {100*np.mean(np.abs(err)):.2f} (bias {100*np.mean(err):+.2f}), by log of the number {100*np.mean(np.abs(errg)):.2f} (bias {100*np.mean(errg):+.2f}) n={len(err)}")
# DraftKings line against Kalshi: where does the main line sit?
M=pd.read_pickle('main.pkl'); M=M[M.season==2026]; rows=[]
S={'RECY':'RECY','REC':'REC','RUSH':'RUSH','PASS':'PASS','PTD':'PTD','CMP':'CMP','ATT':'ATT','INT':'INT','CAR':'CAR','RR':'RR'}
Q={k:g.sort_values('k')[['k','p']].values for k,g in q.dropna(subset=['player_id']).groupby(['game_id','player_id','s'])}
for r in M.itertuples():
    a=Q.get((r.game_id,r.player_id,r.s)); 
    if a is None: continue
    k=int(r.close+.5); lo=a[a[:,0]<=k]; hi=a[a[:,0]>=k]
    if len(lo) and len(hi):
        x,y=lo[-1],hi[0]; p=x[1] if x[0]==y[0] else E(L(x[1])+(L(y[1])-L(x[1]))*(k-x[0])/(y[0]-x[0])); rows.append((r.s,p,r.hit,x[0]==k or y[0]==k))
R=pd.DataFrame(rows,columns=['s','p','hit','exact']); print('DraftKings main lines priced from Kalshi',len(R),'of',len(M[M.game_id.isin(q.game_id)])); print(R.groupby('s').agg(n=('p','size'),kal=('p','mean'),sd=('p','std'),hit=('hit','mean'),exact=('exact','mean')).round(3).to_string()); print('all',R.p.mean().round(4),R.hit.mean().round(4))
