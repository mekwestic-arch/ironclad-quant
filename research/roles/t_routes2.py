"""Same test as before, but with guessed routes where charted ones wouldn't exist yet. 2026 is a season nothing was fitted on."""
import sys; sys.path.insert(0,'/home/claude/nfl/study'); sys.path.insert(0,'/home/claude/nfl/role')
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
import fit; from fit import run, S
P=pd.read_pickle('/home/claude/nfl/role/r1.pkl'); P['dome']=P.roof.isin(['dome','closed']).astype(float); P['windy']=np.clip(P.wind.fillna(0)-10,0,15)/10*(1-P.dome); P['tot']=(P.total-44)/7; P['fav7']=P.fav/7
X=pd.read_pickle('/home/claude/nfl/role/X2.pkl'); fs=['out','dout','hitch','slant','cross','dig','go','post','corner','screen','swing','wheel','angle']; dec=.5**(1/8); db=X.groupby(['defteam','ord']).size().rename('db')
G=X[['g_'+f for f in fs]].values; O=np.stack([(X.f==f).values.astype(float) for f in fs],1); has=X.receiver_player_id.notna().values&(G.sum(1)>0); X['cmp']=X.complete_pass.fillna(0)
now=lambda: None
def weights(kind):                       # kind: 'real' uses charted routes when they exist, 'guess' never does, 'live' = charted for finished seasons only (what we'd have in-season)
    return O if kind=='real' else G
def table(keys,W,val=None,mask=None):
    v=W*(X[val].values[:,None] if val else 1); d=pd.DataFrame(v[mask],columns=fs); 
    for k in keys: d[k]=X[k].values[mask]
    return d.groupby(keys)[fs].sum()
def defense(val,k,src):
    """src(season_of_row, season_now): which weights to use"""
    m=has; tg=table(['defteam','ord'],G,val,m).join(db); to=table(['defteam','ord'],O,val,m).join(db); lgG=(tg[fs].sum()/tg.db.sum()).values; z=to[to.index.get_level_values(1)<202600]; lgO=(z[fs].sum()/z.db.sum()).values; out={}
    for tm,x in tg.groupby(level=0):
        rows=[(o,r[fs].values.astype(float),r.db,to.loc[(tm,o),fs].values.astype(float)) for (q,o),r in x.sort_index().iterrows()]
        for i,(o,_,_,_) in enumerate(rows):
            s=o//100; a=np.zeros(len(fs)); e=0.0; w=1.0; ps=s
            for j in range(i-1,max(-1,i-40),-1):
                oj,gj,dj,oo=rows[j]; sj=oj//100
                if sj!=ps: w*=.35**(ps-sj); ps=sj
                use_real=src(sj,s); a+=w*(oo/lgO if use_real else gj/lgG); e+=w*dj; w*=dec
                if w<.004: break
            out[(tm,o)]=np.log((a+k)/(e+k))
    return out
pg=table(['receiver_player_id','ord'],G,None,has); po=table(['receiver_player_id','ord'],O,None,has); pg={k:v for k,v in zip(pg.index,pg.values)}; po={k:v for k,v in zip(po.index,po.values)}
X['pos_']=X.pos; base={q:G[has&(X.pos_==q).values].sum(0) for q in('WR','TE','RB')}; base={q:v/v.sum() for q,v in base.items()}
Q=P[P.season.between(2023,2026)].copy().sort_values(['player_id','ord']).reset_index(drop=True)
def mix(src,carry=.6,dk=.97,pr=15):
    sh=np.zeros((len(Q),len(fs))); prev=None; hist=[]
    for i,(pid,o,q,s) in enumerate(zip(Q.player_id,Q.ord,Q.pos,Q.season)):
        if q not in base: continue
        if pid!=prev: hist=[]; prev=pid
        v=np.zeros(len(fs)); w=1.0; ps=s
        for (oj,sj) in reversed(hist):
            if sj!=ps: w*=carry**(ps-sj); ps=sj
            t=(po if src(sj,s) else pg).get((pid,oj)); 
            if t is not None: v+=w*t
            w*=dk
            if w<.01: break
        z=v+pr*base[q]; sh[i]=z/z.sum(); hist.append((o,s))
    return sh
real=lambda a,b: a<2026; guess=lambda a,b: False; live=lambda a,b: a<b       # live: this season guessed, earlier seasons charted
M={'charted':real,'as we would have it':live,'guessed only':guess}; SH={n:mix(f) for n,f in M.items()}
yw={v:np.array([ (G[has][:,i]*X[v].values[has]).sum()/G[has][:,i].sum() for i in range(len(fs))]) for v in('y','cmp')}; print('yards per target by route',dict(zip(fs,yw['y'].round(1))))
if __name__=='__main__':
    for stat,val,lo,b0 in (('RECY','y',15,['pos_RECY','d_ypd','zone_x']),('REC','cmp',1.8,['pos_REC','d_suc','zone_x'])):
        for k in (150,300):
            for n,f in M.items():
                dv=defense(val,k,f); w=SH[n]*yw[val]; w=w/np.maximum(w.sum(1,keepdims=True),1e-9); bw={q:base[q]*yw[val]/(base[q]*yw[val]).sum() for q in base}; D=np.array([dv.get((t,o),np.zeros(len(fs))) for t,o in zip(Q.opponent_team,Q.ord)]); Q['route_x']=(w*D).sum(1)-np.array([(bw[q]*m).sum() if q in bw else 0 for q,m in zip(Q.pos,D)]); fit.P=Q
                print(f'\n{stat} prior {k}, routes {n}; spread',Q.loc[(Q.pos=='WR')&(Q['u_'+stat]>lo),'route_x'].std().round(4)); run(stat,['WR'],lo,b0+['route_x','vt','bt','qbq','tot','dome','windy'],seas=(2023,2025)); run(stat,['WR','TE'],lo,b0+['route_x','vt','bt','qbq','tot','dome','windy'],seas=(2023,2025))
                if n!='charted': run(stat,['WR','TE'],lo,b0+['route_x','vt','bt','qbq','tot','dome','windy'],seas=(2026,2026)); run(stat,['WR','TE'],lo,b0+['route_x','vt','bt','qbq','tot','dome','windy'],seas=(2023,2026))
