"""Is the top-receiver effect really a straight line? Look at the very most thrown-to receivers by themselves, and try simpler forms."""
import sys; sys.path.insert(0,'/home/claude/nfl/study')
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
import fit; from fit import run, S
P=pd.read_pickle('/home/claude/nfl/role/r4.pkl'); cx=['vt','bt','qbq','fav7','tot','dome','windy']; b=['pos_REC','d_suc','rt']
z=P.z_volume; P['xv_hi']=P.x_volume_REC*(z>1.5); P['xv_mid']=P.x_volume_REC*((z<=1.5)&(z>.5)); P['xv_mm']=P.x_volume_REC*((z<=.5)&(z>-.5)); P['xv_lo']=P.x_volume_REC*(z<=-.5); P['xv_c']=P.x_volume_REC/np.where(z.abs()>1e-6,z,1)*z.clip(-1.2,1.2)
# class factors: how the top receiver, slot and outside receivers did against this defense, next to their usual, earlier games only
W=(P.pos=='WR')&P.u_REC.notna(); D=P[W].copy(); top=D[D.u_TGT>=4].sort_values('u_TGT').groupby(['game_id','opponent_team']).tail(1).index; P['top']=0.0; P.loc[top,'top']=1.0; P['inside']=((P.slot>=.38)&W).astype(float)
def cls(mask,stat,pr,half=8,carry=.35):
    d=P[W&mask]; lg=d[S[stat]].sum()/d['u_'+stat].sum(); t=d.groupby(['opponent_team','ord','season']).apply(lambda x: pd.Series({'a':x[S[stat]].sum(),'e':x['u_'+stat].sum()})).reset_index().sort_values(['opponent_team','ord']); games=P[W].groupby(['opponent_team','ord','season']).size().reset_index()[['opponent_team','ord','season']].sort_values(['opponent_team','ord']); t=games.merge(t,on=['opponent_team','ord','season'],how='left').fillna(0); out={}; dec=.5**(1/half)
    for tm,x in t.groupby('opponent_team'):
        a=e=0.0; ps=None
        for o,s,aa,ee in zip(x.ord,x.season,x.a,x.e):
            if ps is not None and s!=ps: a*=carry; e*=carry
            out[(tm,o)]=np.log((a+pr*lg)/(lg*(e+pr))); a=a*dec+aa; e=e*dec+ee; ps=s
    return out
for nm,mask,pr in (('no1',P.top==1,22),('rest',P.top==0,35),('in',P.inside==1,15),('out',P.inside==0,30)):
    o=cls(mask,'REC',pr); P['f_'+nm]=[o.get((t,q),0.0) for t,q in zip(P.opponent_team,P.ord)]
P['x_no1']=P.top*(P.f_no1-P.pos_REC); P['x_rest']=(1-P.top)*(P.f_rest-P.pos_REC); P['x_cls']=P.x_no1+P.x_rest; P['x_in']=P.inside*(P.f_in-P.pos_REC)+(1-P.inside)*(P.f_out-P.pos_REC); P.loc[~W,['x_no1','x_rest','x_cls','x_in']]=0; fit.P=P
run('REC',['WR'],1.8,b+['x_volume_REC','x_slot_REC']+cx,seas=(2020,2026)); run('REC',['WR'],1.8,b+['xv_hi','xv_mid','xv_mm','xv_lo','x_slot_REC']+cx,seas=(2020,2026)); run('REC',['WR'],1.8,b+['xv_c','x_slot_REC']+cx,seas=(2020,2026)); run('REC',['WR'],1.8,b+['x_no1','x_rest','x_slot_REC']+cx,seas=(2020,2026)); run('REC',['WR'],1.8,b+['x_cls','x_in']+cx,seas=(2020,2026)); run('REC',['WR'],1.8,b+['x_volume_REC','x_cls','x_slot_REC','x_in']+cx,seas=(2020,2026))
m=(P.pos=='WR')&(P.u_REC>=1.8)&(P.z_volume>1.5); print('the most thrown-to: rows',m.sum(),'spread of the line',(P[m].x_volume_REC).std().round(3),'extremes',P[m].x_volume_REC.quantile([.01,.05,.95,.99]).round(3).to_dict())
q=P[m&P.season.between(2020,2026)].copy(); q['b']=pd.cut(q.x_volume_REC,[-1,-.2,-.1,-.05,.05,.1,.2,1]); g=q.groupby('b'); print((g.receptions.sum()/g.u_REC.sum()).round(3).to_frame('got / usual').assign(n=g.size()).T.to_string())
P.to_pickle('/home/claude/nfl/role/r6.pkl')
