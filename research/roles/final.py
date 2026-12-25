import sys; sys.path.insert(0,'/home/claude/nfl/study')
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
import fit; from fit import run, S
P=pd.read_pickle('/home/claude/nfl/role/r6.pkl'); cx=['vt','bt','qbq','fav7','tot','dome','windy']; W=(P.pos=='WR')
q=((P.slot-.30)/.16).clip(0,1); P['side']=np.where(W,q*P.f_in+(1-q)*P.f_out-P.pos_REC,0); P['volx']=.1*np.tanh(P.x_volume_REC/.1); P['no1x']=P.x_no1
fit.P=P
for s in ((2020,2022),(2023,2026),(2020,2026)): run('REC',['WR'],1.8,['pos_REC','d_suc','rt','volx','side']+cx,seas=s)
for s in ((2020,2022),(2023,2026),(2020,2026)): run('REC',['WR'],1.8,['pos_REC','d_suc','rt','volx','x_slot_REC']+cx,seas=s)
def look(stat,lo,specs,seas=range(2020,2027)):
    m=P.pos.eq('WR')&(P['u_'+stat]>=lo)&P.season.isin(seas)&(P['n_'+stat]>1.2)&P.total.notna(); d=P[m].reset_index(drop=True); y=d[S[stat]].clip(lower=0).values.astype(float); u=d['u_'+stat].values; X=d[cx].fillna(0).values.astype(float); dv={}
    for n,sp in specs.items():
        L=sum(w*d[f].fillna(0).values for f,w in sp.items()); b,se,mu=fit.fit(y,u*np.exp(L),X,d.game_id.values); rest=mu/np.exp(L); r=pd.DataFrame({'w':d.ord,'s':d.season,'L':L,'y':y,'e':rest,'z':d.z_volume}); r['q']=r.groupby('w').L.rank(pct=True); g=lambda a:100*(a.y.sum()/a.e.sum()-1); per=[round(g(x[x.q>.8])-g(x[x.q<=.2])) for _,x in r.groupby('s')]; dv[n]=2*np.where(y>0,y*np.log(np.maximum(y,1e-9)/mu)-(y-mu),mu); hi=r[r.z>1]; hi=hi.assign(q=hi.groupby('s').L.rank(pct=True))
        print(f"{stat:5s}{n:26s} corr {np.corrcoef(L,(y-rest)/np.sqrt(rest))[0,1]:.4f} spread {L.std():.3f} softest fifth {g(r[r.q>.8]):+.1f}% toughest {g(r[r.q<=.2]):+.1f}% top 7% {g(r[r.q>.93]):+.1f}% gap by season {per} | stars: softest {g(hi[hi.q>.8]):+.1f}% toughest {g(hi[hi.q<=.2]):+.1f}%")
    n=list(dv); gi=pd.factorize(d.game_id)[0]
    for k in n[1:]: s=np.bincount(gi,dv[n[0]]-dv[k]); print(f'      {k}: better than now by t {s.sum()/np.sqrt((s**2).sum()):.2f}')
b={'pos_REC':.33,'d_suc':.26}
look('REC',1.8,{'now':{'pos_REC':.34,'d_suc':.16,'zone_x':.48},'straight lines':{**b,'rt':1.5,'x_volume_REC':.24,'x_slot_REC':.18},'capped, side':{**b,'rt':1.5,'volx':.3,'side':.15},'capped, side, more':{**b,'rt':1.7,'volx':.4,'side':.2},'routes only':{**b,'rt':1.5},'routes and side':{**b,'rt':1.5,'side':.15}})
print('side: spread',P[W&(P.u_REC>=1.8)].side.std().round(3),'largest',P[W&(P.u_REC>=1.8)].side.abs().max().round(3))
