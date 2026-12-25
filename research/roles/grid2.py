"""How long should the memory be? A wide grid, to be sure the choice sits on a plateau and not on a lucky spike."""
import sys; sys.path.insert(0,'/home/claude/nfl/study'); sys.path.insert(0,'/home/claude/nfl/role')
import pandas as pd, numpy as np, warnings, contextlib, io; warnings.filterwarnings('ignore')
import fit; from fit import S
def load(f,cut):
    ns={'__name__':'x'}; 
    with contextlib.redirect_stdout(io.StringIO()): exec(compile(open(f).read().split(cut)[0],f,'exec'),ns)
    return ns
A=load('/home/claude/nfl/role/t_routes2t.py',"if __name__=='__main__':"); B=load('/home/claude/nfl/role/t_routes3.py',"for stat,val,lo,b0 in"); print('loaded')
def rowsof(ns,which):
    G=ns['G']; O=ns['O']; n=len(ns['fs']); db=ns['db']; 
    if which=='A': tg=ns['table'](['defteam','ord'],G,'cmp',ns['has']).join(db); to=ns['table'](['defteam','ord'],O,'cmp',ns['has']).join(db); z=to[to.index.get_level_values(1)<202600]
    else: tg=ns['table'](['defteam','ord'],G,'cmp').join(db); to=ns['table'](['defteam','ord'],O,'cmp').join(db); z=to
    f=ns['fs']; lgG=(tg[f].sum()/tg.db.sum()).values; lgO=(z[f].sum()/z.db.sum()).values; R={}
    for tm,x in tg.groupby(level=0): R[tm]=[(o,r[f].values.astype(float)/lgG,r.db,to.loc[(tm,o),f].values.astype(float)/lgO) for (q,o),r in x.sort_index().iterrows()]
    return R
RA,RB=rowsof(A,'A'),rowsof(B,'B')
def factor(R,k,half,carry):
    out={}; dec=.5**(1/half)
    for tm,rows in R.items():
        for i,(o,_,_,_) in enumerate(rows):
            s=o//100; a=0; e=0.0; w=1.0; ps=s
            for j in range(i-1,max(-1,i-60),-1):
                oj,gj,dj,oo=rows[j]; sj=oj//100
                if sj!=ps: w*=carry**(ps-sj); ps=sj
                a=a+w*(oo if sj<s else gj); e+=w*dj; w*=dec
                if w<.004: break
            out[(tm,o)]=np.log((a+k)/(e+k)) if e else None
    return out
P=pd.read_pickle('/home/claude/nfl/role/r3.pkl'); cx=['vt','bt','qbq','fav7','tot','dome','windy']
def feat(ns,R,mixer,k,half,carry,name):
    d=factor(R,k,half,carry); Q=ns['Q']; yw=ns['yw']['cmp']; SH=mixer; base=ns['base']; w=SH*yw; w=w/np.maximum(w.sum(1,keepdims=True),1e-9); bw={q:base[q]*yw/(base[q]*yw).sum() for q in base}; n=len(yw); zero=np.zeros(n)
    D=np.array([(lambda v: v if v is not None else zero)(d.get((t,o))) for t,o in zip(Q.opponent_team,Q.ord)]); return pd.DataFrame({'player_id':Q.player_id,'ord':Q.ord,name:(w*D).sum(1)-np.array([(bw[q]*m).sum() if q in bw else 0 for q,m in zip(Q.pos,D)])})
def score(col,stat='REC',lo=1.8,rest=('pos_REC','d_suc','x_volume_REC','x_slot_REC')):
    m=P.pos.eq('WR')&(P['u_'+stat]>=lo)&P.season.between(2020,2026)&(P['n_'+stat]>1.2)&P.total.notna(); d=P[m].reset_index(drop=True); y=d[S[stat]].clip(lower=0).values.astype(float); u=d['u_'+stat].values; f=list(rest)+([col] if col else []); X=d[f+cx].fillna(0).values.astype(float); D=0; g=np.zeros(len(d))
    for s in range(2020,2027):
        tr=(d.season!=s).values; te=~tr; b,se,_=fit.fit(y[tr],u[tr],X[tr],d.game_id.values[tr]); mu=u*np.exp(b[0]+X@b[1:]); g[te]=mu[te]
    dev=2*np.where(y>0,y*np.log(np.maximum(y,1e-9)/g)-(y-g),g); b,se,_=fit.fit(y,u,X,d.game_id.values); i=len(rest)+1; return dev.mean(),(b[i],b[i]/se[i]) if col else None
print('no routes',score(None)[0].round(5))
A_SH=A['SH']['as we would have it']; B_SH=B['SH']['as we would have it']
for half in (8,):
    for carry in (.6,):
        for k in (150,300):
            n=f'q'; x=pd.concat([feat(A,RA,A_SH,k,half,carry,n)[lambda t:t.ord>=202300],feat(B,RB,B_SH,k,half,carry,n)]).drop_duplicates(['player_id','ord']); P=P.drop(columns=[c for c in ['q'] if c in P]).merge(x,on=['player_id','ord'],how='left'); P['q']=P.q.fillna(0); r=score('q'); print(f'half {half:2d} games, last season x{carry}, prior {k:3d}: fit {r[0]:.5f}  weight {r[1][0]:+.2f} (t {r[1][1]:.1f})',flush=True)
# final choice: half 8, last season x0.6, prior 150 -> keep the feature and look at every season by itself
x=pd.concat([feat(A,RA,A_SH,150,8,.6,'rt')[lambda t:t.ord>=202300],feat(B,RB,B_SH,150,8,.6,'rt')]).drop_duplicates(['player_id','ord']); P=P.drop(columns=['q']).merge(x,on=['player_id','ord'],how='left'); P['rt']=P.rt.fillna(0); P.to_pickle('/home/claude/nfl/role/r4.pkl'); fit.P=P
for s in ((2020,2022),(2023,2025),(2026,2026),(2020,2025),(2020,2026)): fit.run('REC',['WR'],1.8,['pos_REC','d_suc','rt','x_volume_REC','x_slot_REC']+cx,seas=s)
for s in ((2020,2022),(2023,2025),(2026,2026),(2020,2025),(2020,2026)): fit.run('RECY',['WR'],15,['pos_RECY','d_ypd','zone_x','rt','x_volume_REC']+cx,seas=s)
for ps in (['TE'],['RB']): fit.run('REC',ps,1.8 if ps==['TE'] else 1.3,['pos_REC','d_suc','rt']+cx,seas=(2020,2026))
fit.run('TGT',['WR'],3,['pos_REC','rt','x_volume_REC','x_slot_REC']+cx,seas=(2020,2026))
