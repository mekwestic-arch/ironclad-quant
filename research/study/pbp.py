import pandas as pd, numpy as np, glob, json, unicodedata, re
from inplay import many, MU
def key(n): n=unicodedata.normalize('NFKD',str(n)); return ' '.join(sorted(re.sub(r'[^a-z ]+',' ',''.join(c for c in n if not unicodedata.combining(c)).lower()).split()))
d=pd.read_pickle('d.pkl'); d=d[(d.lv==4)&d.pc.notna()&(d.ret==0)]; ix={}
for r in d.itertuples(): ix[(r.yr,key(r.na),key(r.nb))]=(r,0); ix[(r.yr,key(r.nb),key(r.na))]=(r,1)
R=[]; miss=0; used=0
for f in sorted(glob.glob('/home/claude/ten/raw/arch/slam_pointbypoint/202[2-4]-*-matches.csv')):
    m=pd.read_csv(f); p=pd.read_csv(f.replace('matches','points'),low_memory=False); g=dict(list(p.groupby('match_id')))
    for x in m.itertuples():
        n=str(x.match_num); 
        if not n[:1] in '12' or x.match_id not in g: continue
        h=[ix[k] for k in [(x.year,key(x.player1),key(x.player2))] if k in ix]
        if not h: miss+=1; continue
        r,fl=h[0]; q=g[x.match_id]; q=q[(q.PointServer.isin([1,2]))]; p0=1-r.pc if fl else r.pc; y=1-r.y if fl else r.y; used+=1; sets=[0,0]; G=[0,0]; last=None; prev=(0,0)
        for s,z in q.groupby('SetNo'):
            gn=z.drop_duplicates('GameNo'); 
            for t in gn.itertuples():
                # games at the start of this game
                i=z[z.GameNo<t.GameNo]; ga=int(i.P1GamesWon.iloc[-1]) if len(i) else 0; gb=int(i.P2GamesWon.iloc[-1]) if len(i) else 0
                if len(i): e=i.iloc[-1]; ga=int(e.P1GamesWon); gb=int(e.P2GamesWon)
                if ga+gb!=t.GameNo-1 and len(i): 
                    # the last point of a game does not always carry the new score
                    w=e.PointWinner; 
                if ga>6 or gb>6 or (ga==6 and gb==6): continue
                R.append((x.match_id,'m' if n[0]=='1' else 'w',r.sf,r.bo,p0,y,sets[0],sets[1],ga,gb,int(t.PointServer)-1,G[0]+ga,G[1]+gb))
            w=z.iloc[-1]; a,b=int(w.P1GamesWon),int(w.P2GamesWon); 
            sw=int(w.SetWinner) if str(w.SetWinner).replace('.0','') in('1','2') else (1 if w.PointWinner==1 else 2); sets[sw-1]+=1; G[0]+=a; G[1]+=b
r=pd.DataFrame(R,columns='id sex sf bo p y s1 s2 ga gb sv g1 g2'.split()); r['mu']=[MU[(a,b)] for a,b in zip(r.sex,r.sf)]; print('matches',used,'missed',miss,'game starts',len(r)); I=lambda c:r[c].values.astype(np.int64)
ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
for sv,nm in ((I('sv'),'server known'),(np.full(len(r),2),'server unknown')):
    z=np.clip(many(r.p.values,r.mu.values,I('bo'),I('s1'),I('s2'),I('ga'),I('gb'),sv,r.g1.values.astype(float),r.g2.values.astype(float),.3,20.),1e-6,1-1e-6); print(nm,'ll',round(ll(z,r.y.values),4),'price only',round(ll(r.p.values,r.y.values),4)); b=pd.cut(z,[0,.05,.1,.2,.3,.4,.5,.6,.7,.8,.9,.95,1]); print(pd.DataFrame({'z':z,'y':r.y.values}).groupby(b).agg(n=('y','size'),said=('z','mean'),got=('y','mean')).round(3).T.to_string())
