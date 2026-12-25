import sys; sys.path.insert(0,'/home/claude/nfl/study')
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
import fit; from fit import run, S
P=pd.read_pickle('/home/claude/nfl/role/r6.pkl'); cx=['vt','bt','qbq','fav7','tot','dome','windy']; z=P.z_volume; sl=P.x_volume_REC/np.where(z.abs()>1e-6,z,1)
V={'line':P.x_volume_REC,'z up to 1.2':sl*z.clip(-1.2,1.2),'z up to .8':sl*z.clip(-.8,.8),'cut at .1':P.x_volume_REC.clip(-.1,.1),'cut at .06':P.x_volume_REC.clip(-.06,.06),'soft .1':.1*np.tanh(P.x_volume_REC/.1),'soft .06':.06*np.tanh(P.x_volume_REC/.06),'z>.5 or < -.5':sl*np.sign(z)*(z.abs()>.5),'top half only':sl*z.clip(0,1.2),'z up to 1.2, soft .08':.08*np.tanh(sl*z.clip(-1.2,1.2)/.08)}
def cv(names,extra,seas=range(2020,2027)):
    m=P.pos.eq('WR')&(P.u_REC>=1.8)&P.season.isin(seas)&(P.n_REC>1.2)&P.total.notna(); base=['pos_REC','d_suc','rt']+extra; d=P[m].reset_index(drop=True); y=d[S['REC']].clip(lower=0).values.astype(float); u=d.u_REC.values
    for n in names:
        X=d[base+cx].fillna(0).values.astype(float); 
        if n: X=np.c_[V[n][m].values,X]
        g=np.zeros(len(d))
        for s in seas: tr=(d.season!=s).values; te=~tr; b,_,_=fit.fit(y[tr],u[tr],X[tr],d.game_id.values[tr]); g[te]=(u*np.exp(b[0]+X@b[1:]))[te]
        b,se,_=fit.fit(y,u,X,d.game_id.values); dev=(2*np.where(y>0,y*np.log(np.maximum(y,1e-9)/g)-(y-g),g)).mean(); 
        # halves of the seasons, to see that it isn't one stretch
        t=[]; 
        for a,c in ((2020,2022),(2023,2026)): k=d.season.between(a,c).values; bb,ss,_=fit.fit(y[k],u[k],X[k],d.game_id.values[k]); t.append((bb[1]/ss[1]).round(1))
        print(f"{str(n):24s} with {extra}: fit {dev:.5f} "+(f"weight {b[1]:+.2f} t {b[1]/se[1]:.1f} spread {V[n][m].std():.3f} effect spread {abs(b[1])*V[n][m].std():.4f}, by period {t}" if n else ''))
cv([None]+list(V),['x_slot_REC']); print(); cv([None,'z up to 1.2','soft .1','z up to 1.2, soft .08'],['x_in'])
P['sx']=.1*np.tanh(P.x_slot_REC/.1); P['ix']=P.x_in.clip(-.12,.12)
for e in ([],['x_slot_REC'],['sx'],['x_in'],['ix']): V['z up to 1.2, soft .08']; cv(['z up to 1.2, soft .08'],e)
