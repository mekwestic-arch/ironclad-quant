"""Zones, corners, pass rush and missing defenders. Every number uses earlier games only."""
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
P=pd.read_pickle('p2.pkl'); B=pd.read_pickle('pbp.pkl'); B['ord']=B.season*100+B.week
L=B[B.qb_dropback==1].copy(); L['y']=L.receiving_yards.fillna(0)
# ---------- throws by zone: 4 depths x 3 sides
T=B[(B.pass_attempt==1)&B.receiver_player_id.notna()&B.air_yards.notna()&B.pass_location.notna()].copy(); T['dz']=np.digitize(T.air_yards,[0,10,20]); T['sd']=T.pass_location.map({'left':0,'middle':1,'right':2}); T['z']=T.dz*3+T.sd; T['y']=T.receiving_yards.fillna(0)
db=L.groupby(['defteam','ord']).size().rename('db'); lgz=T.groupby('z').y.sum()/len(L)          # league yards per dropback from each zone
D=T.pivot_table(index=['defteam','ord'],columns='z',values='y',aggfunc='sum',fill_value=0).join(db); half=8; dec=.5**(1/half); carry=.35
def roll(tab,cols,k,lg,off=None):
    out={}
    for t,x in tab.groupby(level=0):
        a=np.zeros(len(cols)); e=0.0; ps=None
        for (tt,o),r in x.sort_index().iterrows():
            s=o//100
            if ps is not None and s!=ps: a=a*carry; e*=carry
            out[(t,o)]=np.log((a+k*lg)/((e+k)*lg)); a=a*dec+r[cols].values.astype(float); e=e*dec+float(r['db']); ps=s
    return out
Z=list(range(12)); zi=roll(D,Z,170,lgz.values)
# offense adjustment would need another pass; schedule effects are partly in the position ratio already
Pz=T.pivot_table(index=['receiver_player_id','ord'],columns='z',values='y',aggfunc='sum',fill_value=0).sort_index(); Pt=T.assign(o=1).pivot_table(index=['receiver_player_id','ord'],columns='z',values='o',aggfunc='sum',fill_value=0).sort_index()
exp=T.groupby('z').y.mean().values; pr={}
posz={q:(T.merge(P[['player_id','ord','pos']],left_on=['receiver_player_id','ord'],right_on=['player_id','ord']).query('pos==@q').groupby('z').size().reindex(Z,fill_value=0)) for q in ('WR','TE','RB')}; posz={q:v.values/v.sum() for q,v in posz.items()}
P=P.sort_values(['player_id','ord']).reset_index(drop=True); zs=np.zeros(len(P)); tkey={k:v.values.astype(float) for k,v in Pt.iterrows()}
num=None; prev=None; adot=np.full(len(P),np.nan); shz=np.zeros((len(P),12))
Ta=T.groupby(['receiver_player_id','ord']).air_yards.agg(['sum','size']); Ta={k:(a,b) for k,a,b in zip(Ta.index,Ta['sum'],Ta['size'])}
for i,(pid,o,q,opp,s) in enumerate(zip(P.player_id,P.ord,P.pos,P.opponent_team,P.season)):
    if pid!=prev: num=np.zeros(12); prev=pid; ps=s; ax=an=0.0
    elif s!=ps: num*=.5; ps=s; ax*=.5; an*=.5
    if q in posz:
        sh=(num+12*posz[q]); sh=sh/sh.sum(); w=sh*exp; w=w/w.sum(); shz[i]=sh; v=zi.get((opp,o)); zs[i]=0 if v is None else float((w*v).sum()); adot[i]=(ax+8*{'WR':10.5,'TE':7.5,'RB':0.5}[q])/(an+8)
    t=tkey.get((pid,o)); 
    if t is not None: num=num*.95+t; a,b=Ta[(pid,o)]; ax=ax*.95+a; an=an*.95+b
P['zone']=zs; P['adot']=adot
# league-average receiver of that position against this defense, so 'zone_x' is only what his own spots add
base={}
for q in posz:
    w=posz[q]*exp; w/=w.sum()
    for k,v in zi.items(): base[(q,)+k]=float((w*v).sum())
P['zone_pos']=[base.get((q,t,o),0.0) for q,t,o in zip(P.pos,P.opponent_team,P.ord)]; P['zone_x']=P.zone-P.zone_pos
# ---------- defense efficiency per dropback and per run, adjusted for the offenses faced
def eff(x,val,k):
    g=x.groupby(['defteam','posteam','ord']).agg(v=(val,'sum'),n=(val,'size')).reset_index().sort_values('ord'); lg=x[val].mean(); out={}; dv={};of={}
    for r in g.itertuples():
        d=dv.get(r.defteam,[0,0,r.ord//100]); f=of.get(r.posteam,[0,0,r.ord//100])
        for z in (d,f):
            if z[2]!=r.ord//100: z[0]*=carry; z[1]*=carry; z[2]=r.ord//100
        out[(r.defteam,r.ord)]=d[0]/(d[1]+k); o=f[0]/(f[1]+k)                       # shrunk differences from league average
        a=r.v-r.n*lg; d[0]=d[0]*dec+a-r.n*o; d[1]=d[1]*dec+r.n; f[0]=f[0]*dec+a; f[1]=f[1]*dec+r.n; dv[r.defteam]=d; of[r.posteam]=f
    return out
R=B[(B.rush_attempt==1)&(B.qb_kneel!=1)&(B.qb_scramble!=1)].copy()
R['yc']=R.rushing_yards.fillna(0).clip(-5,25); L['yd']=(L.receiving_yards.fillna(0)).clip(0,45); L['ex']=(L.yd>=20).astype(float); R['ex']=(R.rushing_yards>=12).astype(float)
for n,x,v,k in (('d_ypd',L,'yd',150),('d_epa',L.assign(epa=L.epa.fillna(0)),'epa',150),('d_suc',L.assign(success=L.success.fillna(0)),'success',150),('d_sack',L.assign(sack=L.sack.fillna(0)),'sack',150),('d_expl',L,'ex',200),('d_ypc',R,'yc',150),('d_repa',R.assign(epa=R.epa.fillna(0)),'epa',150),('d_rsuc',R.assign(success=R.success.fillna(0)),'success',150)):
    e=eff(x,v,k); P[n]=[e.get((t,o),0.0) for t,o in zip(P.opponent_team,P.ord)]
P['d_ypd']=np.log1p(P.d_ypd/L.yd.mean()); P['d_ypc']=np.log1p(P.d_ypc/R.yc.mean())
P.to_pickle('p3.pkl'); print(P[['zone','zone_x','zone_pos','d_ypd','d_epa','d_ypc','d_repa','d_sack']].describe().round(3).to_string()); print('league yards per dropback',L.yd.mean(),'per carry',R.yc.mean())
