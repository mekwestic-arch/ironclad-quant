"""Hands and reads: does a sure-handed or first-look receiver beat his own usual, or do better against tight coverage?"""
import sys; sys.path.insert(0,'/home/claude/nfl/study'); sys.path.insert(0,'/home/claude/nfl/role')
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
import fit; from fit import run, S
P=pd.read_pickle('/home/claude/nfl/role/r2.pkl'); R='/home/claude/nfl/raw/'; R2='/home/claude/nfl/raw2/'; fx={'LA':'LAR','JAC':'JAX','WSH':'WAS'}
B=pd.concat([pd.read_csv(f'{R}pbp_{y}.csv.gz',low_memory=False,usecols=['game_id','play_id','season','week','defteam','posteam','receiver_player_id','complete_pass','cp','cpoe','xyac_mean_yardage','yards_after_catch','air_yards','pass_attempt','qb_dropback','two_point_attempt']) for y in range(2022,2027)]); B['defteam']=B.defteam.replace(fx); B=B[(B.two_point_attempt!=1)&(B.pass_attempt==1)]
N=pd.concat([pd.read_csv(p,low_memory=False,usecols=['nflverse_game_id','nflverse_play_id','is_screen_pass','read_thrown','is_contested_ball','is_catchable_ball','is_created_reception','is_drop']) for p in [f'{R2}ftn_2022.csv']+[f'{R}ftn_{y}.csv' for y in range(2023,2027)]]).rename(columns={'nflverse_game_id':'game_id','nflverse_play_id':'play_id'})
T=B[B.receiver_player_id.notna()].merge(N,on=['game_id','play_id'],how='left'); T['ord']=T.season*100+T.week
b=lambda c:(T[c]==True).astype(float); T['con']=b('is_contested_ball'); T['conc']=T.con*T.complete_pass; T['ctb']=b('is_catchable_ball'); T['drp']=b('is_drop'); T['cre']=b('is_created_reception'); T['r1']=(T.read_thrown=='1').astype(float); T['chk']=(T.read_thrown=='CHK').astype(float); T['des']=((T.read_thrown=='DES')|b('is_screen_pass').astype(bool)).astype(float); T['ec']=T.cp.fillna(T.cp.mean()); T['oe']=T.complete_pass-T.ec; T['yo']=np.where((T.complete_pass==1)&T.xyac_mean_yardage.notna(),T.yards_after_catch-T.xyac_mean_yardage,0); T['o']=1.0
cols=['o','con','conc','ctb','drp','cre','r1','chk','des','oe','yo','complete_pass']; A=T.groupby(['receiver_player_id','ord'])[cols].sum(); A={k:v for k,v in zip(A.index,A.values)}
q={'WR':0,'TE':1,'RB':2}; pj=P[['player_id','ord','pos']].drop_duplicates(['player_id','ord']); T=T.merge(pj.rename(columns={'player_id':'receiver_player_id'}),on=['receiver_player_id','ord'],how='left'); mu={p:T[T.pos==p][cols].mean().values for p in q}; print({p:dict(zip(cols,v.round(3))) for p,v in mu.items()})
# how much of it is real: split halves within a season
h=T.assign(h=T.week%2).groupby(['receiver_player_id','season','h'])[cols].sum().unstack(); 
for c,den in (('conc','con'),('drp','ctb'),('cre','o'),('r1','o'),('con','o'),('oe','o'),('yo','complete_pass'),('des','o'),('chk','o')):
    n=h['o'].min(axis=1)>=25; x=h[c]/h[den].replace(0,np.nan); x=x[n].dropna(); print(f'{c}/{den}: halves of a season agree {x.corr().iloc[0,1]:.2f} (n {len(x)})')
Q=P[P.season>=2023].copy().sort_values(['player_id','ord']).reset_index(drop=True); F=np.zeros((len(Q),7)); prev=None
allp=P[P.season>=2022].sort_values(['player_id','ord'])[['player_id','ord','pos','season']]; rows={}
for pid,o,p,s in zip(allp.player_id,allp.ord,allp.pos,allp.season):
    if p not in q: continue
    if pid!=prev: v=np.zeros(len(cols)); prev=pid; ps=s
    elif s!=ps: v=v*.6; ps=s
    m=mu[p]; d=dict(zip(cols,v)); e=dict(zip(cols,m)); rows[(pid,o)]=[(d['r1']+20*e['r1'])/(d['o']+20),(d['con']+30*e['con'])/(d['o']+30),(d['conc']+15*e['conc']/e['con'])/(d['con']+15)-e['conc']/e['con'],(d['drp']+80*e['drp']/e['ctb'])/(d['ctb']+80)-e['drp']/e['ctb'],(d['oe']+80*0)/(d['o']+80),(d['cre']+50*e['cre'])/(d['o']+50),(d['yo'])/(d['complete_pass']+60)]
    z=A.get((pid,o)); 
    if z is not None: v=v*.97+z
nm=['t_r1','t_con','t_conc','t_drop','t_cpoe','t_cre','t_yac']; M=np.array([rows.get((a,b_),[np.nan]*7) for a,b_ in zip(Q.player_id,Q.ord)]); 
for i,n in enumerate(nm): Q[n]=M[:,i]; w=(Q.pos=='WR')&(Q.u_REC>1.8); Q[n]=((Q[n]-Q.loc[w,n].mean())/Q.loc[w,n].std()).clip(-3,3)
# defenses that contest a lot
D=T.groupby(['defteam','ord'])[['con','o','drp','ctb']].sum().reset_index().sort_values(['defteam','ord']); out={}
for t,x in D.groupby('defteam'):
    a=np.zeros(2); ps=None
    for o,c,n in zip(x.ord,x.con,x.o):
        if ps is not None and o//100!=ps: a*=.35
        out[(t,o)]=(a[0]+200*.13)/(a[1]+200); a=a*.5**(1/8)+np.array([c,n]); ps=o//100
Q['dcon']=[out.get((t,o),np.nan) for t,o in zip(Q.opponent_team,Q.ord)]; Q['dcon']=((Q.dcon-Q.dcon.mean())/Q.dcon.std()).fillna(0); Q['x_hands']=Q.dcon*Q.t_conc; Q['x_con']=Q.dcon*Q.t_con; Q['x_cpoe']=Q.dcon*Q.t_cpoe; fit.P=Q; cx=['vt','bt','qbq','fav7','tot','dome','windy']
run('REC',['WR'],1.8,['pos_REC','d_suc','rx_REC','x_volume_REC','x_slot_REC']+nm+cx,seas=(2023,2026)); run('RECY',['WR'],15,['pos_RECY','d_ypd','zone_x','rx_REC']+nm+cx,seas=(2023,2026)); run('TGT',['WR'],3,['pos_REC','rx_REC']+nm+cx,seas=(2023,2026)); run('REC',['WR'],1.8,['pos_REC','d_suc','rx_REC','dcon','t_conc','t_con','t_cpoe','x_hands','x_con','x_cpoe']+cx,seas=(2023,2026)); run('REC',['TE'],1.8,['pos_REC','d_suc']+nm+cx,seas=(2023,2026))
