"""Corners: how good are the ones who will play, and does a missing starter on defense matter?"""
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
R='/home/claude/nfl/raw/'; Y=range(2019,2027); fx={'LA':'LAR','JAC':'JAX','WSH':'WAS','OAK':'LV'}
S=pd.concat([pd.read_csv(f'{R}snap_{y}.csv.gz') for y in Y]); S['team']=S.team.replace(fx); S['opponent']=S.opponent.replace(fx); S['ord']=S.season*100+S.week; S=S[S.defense_snaps>0]
G={'CB':'CB','DB':'CB','S':'S','FS':'S','SS':'S','SAF':'S','LB':'LB','ILB':'LB','OLB':'LB','MLB':'LB','DE':'DL','DT':'DL','NT':'DL','DL':'DL','EDGE':'DL'}; S['grp']=S.position.map(G)
A=pd.concat([pd.read_csv(f'{R}adv_def_{y}.csv') for y in Y]); A['ord']=A.season*100+A.week
A=A[['pfr_player_id','ord','def_targets','def_yards_allowed','def_completions_allowed','def_receiving_td_allowed','def_pressures','def_adot']].groupby(['pfr_player_id','ord']).sum().reset_index()
S=S.merge(A,on=['pfr_player_id','ord'],how='left').fillna({'def_targets':0,'def_yards_allowed':0,'def_completions_allowed':0,'def_receiving_td_allowed':0,'def_pressures':0}).sort_values('ord')
lg=S[S.grp=='CB'].def_yards_allowed.sum()/S[S.grp=='CB'].defense_snaps.sum(); print('corner yards allowed per snap',round(lg,3), 'per target', round(S[S.grp=='CB'].def_yards_allowed.sum()/S[S.grp=='CB'].def_targets.sum(),2))
P=pd.read_pickle('p3.pkl'); teams=S[['team','ord']].drop_duplicates().sort_values(['team','ord']); hist={t:list(x.ord) for t,x in teams.groupby('team')}
st={}; seen={}; q={}; byg={k:v for k,v in S.groupby(['ord','team'])}
dec=.5**(1/10)
for o in sorted(S.ord.unique()):
    for (oo,t),x in [(k,byg[k]) for k in byg if k[0]==o]:
        here=set(x.pfr_player_id); L=[z for z in hist[t] if z<o][-4:]; r={}
        usual={p:v for p,v in seen.items() if v[0]==t and v[1] in L}
        for grp in ('CB','S','LB','DL'):
            tot=sum(v[2] for v in usual.values() if v[3]==grp); gone=sum(v[2] for p,v in usual.items() if v[3]==grp and p not in here); r[grp+'_out']=gone/max(tot,.5) if tot else 0
        c=x[x.grp=='CB'].sort_values('defense_snaps',ascending=False); num=den=0
        for p,sn in zip(c.pfr_player_id,c.defense_snaps):
            a=st.get(p,(0,0,o//100)); w=seen[p][2] if p in seen else .25; num+=w*np.log((a[0]+lg*350)/(lg*(a[1]+350))); den+=w
        r['cbq']=num/den if den else 0; best=[np.log((st[p][0]+lg*350)/(lg*(st[p][1]+350))) for p in c.pfr_player_id.head(2) if p in st]; r['cb1']=min(best) if best else 0; q[(t,o)]=r
    for (oo,t),x in [(k,byg[k]) for k in byg if k[0]==o]:
        for p,sn,pc,grp,ya in zip(x.pfr_player_id,x.defense_snaps,x.defense_pct,x.grp,x.def_yards_allowed):
            v=seen.get(p); s0=v[2] if v and v[0]==t else pc; seen[p]=(t,o,.65*s0+.35*pc,grp)
            if grp in('CB','S'):
                a=st.get(p,(0,0,o//100)); f=1 if a[2]==o//100 else .5; st[p]=(a[0]*f*dec+ya,a[1]*f*dec+sn,o//100)
for k in ('cbq','cb1','CB_out','S_out','LB_out','DL_out'): P[k]=[q.get((t,o),{}).get(k,0.0) for t,o in zip(P.opponent_team,P.ord)]
P.to_pickle('p4.pkl'); print(P[['cbq','cb1','CB_out','S_out','LB_out','DL_out']].describe().round(3).to_string())
