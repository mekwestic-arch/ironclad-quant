"""The corners he will really see: nickel for a slot receiver, the outside two for the others, and the side. Is their own record worth anything on top?"""
import sys; sys.path.insert(0,'/home/claude/nfl/study'); sys.path.insert(0,'/home/claude/nfl/role')
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
import fit; from fit import run, S
P=pd.read_pickle('/home/claude/nfl/role/r2.pkl'); R='/home/claude/nfl/raw/'; Y=range(2019,2027); fx={'LA':'LAR','JAC':'JAX','WSH':'WAS','OAK':'LV','SD':'LAC','STL':'LAR'}
spots=pd.read_pickle('/home/claude/nfl/role/spots.pkl'); ro=pd.concat([pd.read_csv(f'{R}ro_{y}.csv',low_memory=False,usecols=['season','gsis_id','pfr_id','ngs_position','depth_chart_position']) for y in Y]).dropna(subset=['gsis_id']); p2g=dict(zip(ro.dropna(subset=['pfr_id']).pfr_id,ro.dropna(subset=['pfr_id']).gsis_id)); ngs={(s,i):n for s,i,n in zip(ro.season,ro.gsis_id,ro.ngs_position)}
D=pd.concat([pd.read_csv(f'{R}snap_{y}.csv.gz') for y in Y]); D['team']=D.team.replace(fx); D['ord']=D.season*100+D.week; D=D[(D.defense_snaps>0)&D.position.isin(['CB','DB'])]; D['gid']=D.pfr_player_id.map(p2g)
A=pd.concat([pd.read_csv(f'{R}adv_def_{y}.csv',usecols=['pfr_player_id','season','week','def_targets','def_yards_allowed','def_completions_allowed']) for y in Y]); A['ord']=A.season*100+A.week; A=A.groupby(['pfr_player_id','ord'])[['def_targets','def_yards_allowed','def_completions_allowed']].sum().reset_index(); D=D.merge(A,on=['pfr_player_id','ord'],how='left').fillna({'def_targets':0,'def_yards_allowed':0,'def_completions_allowed':0})
def role(s,w,g):
    if not isinstance(g,str): return 'O'
    n=ngs.get((s,g)); q=spots.get((s,w,g)); 
    if n=='SLOT_CB' or q=='NB': return 'N'
    return 'O'
D['role']=[role(s,w,g) for s,w,g in zip(D.season,D.week,D.gid)]
# side: which side of the field the throws at him went, so far
T=pd.read_pickle('/home/claude/nfl/role/T.pkl'); T['ord']=T.season*100+T.week; T=T[T['loc']!='m']; sd=T[T.who.notna()].groupby(['who','ord'])['loc'].agg([('n','size'),('l',lambda s:(s=='l').sum())]); sd={k:v for k,v in zip(sd.index,sd.values)}
lg={c:D[c].sum()/D.defense_snaps.sum() for c in('def_yards_allowed','def_completions_allowed')}; print(lg)
st={}; snaps={}; res={}; dec=.5**(1/10); D=D.sort_values('ord')
for o,x in D.groupby('ord'):
    s=o//100
    for t,y in x.groupby('team'):
        r=[]
        for p,g,ro_,sn in zip(y.pfr_player_id,y.gid,y.role,y.defense_snaps):
            a=st.get(p); 
            if a is None: v=(0.,0.); side=.5; w=snaps.get(p,15)
            else:
                f=.5**(s-a[0]); k=350; v=(np.log((a[1]*f+k*lg['def_yards_allowed'])/((a[3]*f+k)*lg['def_yards_allowed'])),np.log((a[2]*f+k*lg['def_completions_allowed'])/((a[3]*f+k)*lg['def_completions_allowed']))); side=(a[5]*f+5*.5)/(a[4]*f+5); w=snaps.get(p,15)
            r.append((ro_,w,v[0],v[1],side))
        res[(t,o)]=r
    for p,g,sn,ya,ca in zip(x.pfr_player_id,x.gid,x.defense_snaps,x.def_yards_allowed,x.def_completions_allowed):
        a=st.get(p) or [s,0.,0.,0.,0.,0.]; f=.5**(s-a[0]); a=[s]+[v*f*dec for v in a[1:]]; a[1]+=ya; a[2]+=ca; a[3]+=sn; z=sd.get((g,o)); 
        if z is not None: a[4]+=z[0]; a[5]+=z[1]
        st[p]=a; snaps[p]=.6*snaps.get(p,sn)+.4*sn
def look(i,t,o,s,l):
    r=res.get((t,o)); 
    if not r: return 0,0
    num=den=al=dl=0
    for ro_,w,vy,vc,side in r:
        v=vy if i==0 else vc; al+=w*v; dl+=w
        m=s if ro_=='N' else (1-s)*(l*side+(1-l)*(1-side))*1.0; num+=w*m*v; den+=w*m
    return (num/den if den else 0),(al/dl if dl else 0)
m=(P.pos=='WR'); 
for i,n in ((0,'RECY'),(1,'REC')):
    z=[look(i,t,o,s,l) if q=='WR' else (0,0) for t,o,s,l,q in zip(P.opponent_team,P.ord,P.slot.fillna(.33),P.lside.fillna(.5),P.pos)]; z=np.array(z); P['cbm_'+n]=z[:,1]; P['cbx_'+n]=z[:,0]-z[:,1]
fit.P=P; cx=['vt','bt','qbq','fav7','tot','dome','windy']; print(P.loc[m,['cbm_REC','cbx_REC','cbm_RECY','cbx_RECY']].describe().round(3).to_string())
for seas in ((2020,2022),(2023,2026),(2020,2026)):
    run('REC',['WR'],1.8,['pos_REC','d_suc','rx_REC','x_volume_REC','x_slot_REC','cbm_REC','cbx_REC']+cx,seas=seas); run('RECY',['WR'],15,['pos_RECY','d_ypd','zone_x','rx_REC','cbm_RECY','cbx_RECY']+cx,seas=seas)
P.to_pickle('/home/claude/nfl/role/r3.pkl')
