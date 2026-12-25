"""An independent look: 2019-2022, routes from Next Gen Stats. Same recipe, other seasons, other labels."""
import sys; sys.path.insert(0,'/home/claude/nfl/study'); sys.path.insert(0,'/home/claude/nfl/role')
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
import fit; from fit import run, S
from sklearn.ensemble import HistGradientBoostingClassifier
P=pd.read_pickle('/home/claude/nfl/role/r1.pkl'); P['dome']=P.roof.isin(['dome','closed']).astype(float); P['windy']=np.clip(P.wind.fillna(0)-10,0,15)/10*(1-P.dome); P['tot']=(P.total-44)/7; P['fav7']=P.fav/7
R='/home/claude/nfl/raw/'; R2='/home/claude/nfl/raw2/'; fx={'LA':'LAR','JAC':'JAX','WSH':'WAS','OAK':'LV','SD':'LAC','STL':'LAR'}; YS=(2019,2020,2021,2022)
use=['game_id','play_id','week','season','posteam','defteam','pass_attempt','qb_dropback','receiver_player_id','air_yards','pass_location','complete_pass','receiving_yards','yards_after_catch','two_point_attempt','down','ydstogo','yardline_100','shotgun']
B=pd.concat([pd.read_csv(f'{R}pbp_{y}.csv.gz',low_memory=False,usecols=use) for y in YS]); B['posteam']=B.posteam.replace(fx); B['defteam']=B.defteam.replace(fx); B=B[(B.two_point_attempt!=1)&(B.qb_dropback==1)]
A=pd.concat([pd.read_csv(f'{R2}part_{y}.csv',low_memory=False,usecols=['nflverse_game_id','play_id','route']) for y in YS]).rename(columns={'nflverse_game_id':'game_id'}); X=B.merge(A,on=['game_id','play_id'],how='left').reset_index(drop=True); X['ord']=X.season*100+X.week
X=X.merge(P[['player_id','ord','pos','slot','adot']].rename(columns={'player_id':'receiver_player_id','adot':'his_adot'}),on=['receiver_player_id','ord'],how='left'); sz=pd.read_pickle('/home/claude/nfl/role/F3.pkl').drop_duplicates('pid',keep='last').set_index('pid'); X['wt']=X.receiver_player_id.map(sz.weight)
fs=['HITCH','OUT','FLAT','CROSS','GO','SCREEN','SLANT','IN','POST','ANGLE','CORNER','WHEEL']; X['mid']=(X.pass_location=='middle').astype(int); X['q']=X.pos.map({'WR':0,'TE':1,'RB':2}); X['stk']=X.air_yards-X.ydstogo; X['y']=X.receiving_yards.fillna(0).clip(0,45); X['cmp']=X.complete_pass.fillna(0)
C=['air_yards','mid','yards_after_catch','complete_pass','q','slot','his_adot','wt','down','ydstogo','stk','yardline_100','shotgun']; t=X.receiver_player_id.notna()&X.air_yards.notna()&X.pass_location.notna()&X.q.notna(); L=X[t&X.route.isin(fs)].copy(); L['fi']=L.route.map({f:i for i,f in enumerate(fs)}); G=np.zeros((len(X),len(fs)))
for s in YS:
    tr=L[L.season!=s]; te=X[t&(X.season==s)]; m=HistGradientBoostingClassifier(max_iter=130,learning_rate=.08,max_leaf_nodes=24,min_samples_leaf=60,l2_regularization=2,random_state=1).fit(tr[C],tr.fi); G[te.index]=m.predict_proba(te[C]); z=L[L.season==s]; print(s,'right',(G[z.index].argmax(1)==z.fi.values).mean().round(3))
O=np.stack([(X.route==f).values.astype(float) for f in fs],1); O[~t.values]=0; has=t.values; dec=.5**(1/8); db=X.groupby(['defteam','ord']).size().rename('db')
def table(keys,W,val=None):
    v=W*(X[val].values[:,None] if val else 1); d=pd.DataFrame(v[has],columns=fs); 
    for k in keys: d[k]=X[k].values[has]
    return d.groupby(keys)[fs].sum()
def defense(val,k,src):
    tg=table(['defteam','ord'],G,val).join(db); to=table(['defteam','ord'],O,val).join(db); lgG=(tg[fs].sum()/tg.db.sum()).values; lgO=(to[fs].sum()/to.db.sum()).values; out={}
    for tm,x in tg.groupby(level=0):
        rows=[(o,r[fs].values.astype(float),r.db,to.loc[(tm,o),fs].values.astype(float)) for (q,o),r in x.sort_index().iterrows()]
        for i,(o,_,_,_) in enumerate(rows):
            s=o//100; a=np.zeros(len(fs)); e=0.0; w=1.0; ps=s
            for j in range(i-1,max(-1,i-40),-1):
                oj,gj,dj,oo=rows[j]; sj=oj//100
                if sj!=ps: w*=.35**(ps-sj); ps=sj
                a+=w*(oo/lgO if src(sj,s) else gj/lgG); e+=w*dj; w*=dec
                if w<.004: break
            out[(tm,o)]=np.log((a+k)/(e+k))
    return out
pg=table(['receiver_player_id','ord'],G); po=table(['receiver_player_id','ord'],O); pg={k:v for k,v in zip(pg.index,pg.values)}; po={k:v for k,v in zip(po.index,po.values)}
base={q:O[has&(X.pos==q).values].sum(0) for q in('WR','TE','RB')}; base={q:v/v.sum() for q,v in base.items()}; Q=P[P.season.between(2019,2022)].copy().sort_values(['player_id','ord']).reset_index(drop=True)
def mix(src,carry=.6,dk=.97,pr=15):
    sh=np.zeros((len(Q),len(fs))); prev=None; hist=[]
    for i,(pid,o,q,s) in enumerate(zip(Q.player_id,Q.ord,Q.pos,Q.season)):
        if q not in base: continue
        if pid!=prev: hist=[]; prev=pid
        v=np.zeros(len(fs)); w=1.0; ps=s
        for (oj,sj) in reversed(hist):
            if sj!=ps: w*=carry**(ps-sj); ps=sj
            z=(po if src(sj,s) else pg).get((pid,oj)); 
            if z is not None: v+=w*z
            w*=dk
            if w<.01: break
        z=v+pr*base[q]; sh[i]=z/z.sum(); hist.append((o,s))
    return sh
M={'charted':lambda a,b:True,'as we would have it':lambda a,b:a<b}; SH={n:mix(f) for n,f in M.items()}; yw={v:np.array([(O[has][:,i]*X[v].values[has]).sum()/O[has][:,i].sum() for i in range(len(fs))]) for v in('y','cmp')}
for stat,val,lo,b0 in (('RECY','y',15,['pos_RECY','d_ypd','zone_x']),('REC','cmp',1.8,['pos_REC','d_suc','zone_x'])):
    for n,f in M.items():
        dv=defense(val,150,f); w=SH[n]*yw[val]; w=w/np.maximum(w.sum(1,keepdims=True),1e-9); bw={q:base[q]*yw[val]/(base[q]*yw[val]).sum() for q in base}; D=np.array([dv.get((t_,o),np.zeros(len(fs))) for t_,o in zip(Q.opponent_team,Q.ord)]); Q['route_x']=(w*D).sum(1)-np.array([(bw[q]*m).sum() if q in bw else 0 for q,m in zip(Q.pos,D)]); fit.P=Q
        print(f'\n{stat} routes {n}; spread',Q.loc[(Q.pos=='WR')&(Q['u_'+stat]>lo),'route_x'].std().round(4))
        for ps in (['WR'],['WR','TE']): run(stat,ps,lo,b0+['route_x','vt','bt','qbq','tot','dome','windy'],seas=(2020,2022))
