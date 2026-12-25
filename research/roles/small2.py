"""The route guesser as the nightly job will run it: only facts found in the public play files, and it must cope when the charting is a few days late."""
import pandas as pd, numpy as np, warnings, json, sys; warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
X=pd.read_pickle('/home/claude/nfl/role/X2.pkl').reset_index(drop=True); fs=['out','dout','hitch','slant','cross','dig','go','post','corner','screen','swing','wheel','angle']
t=X.receiver_player_id.notna()&X.air_yards.notna()&X.pass_location.notna()&X.q.notna(); D=X[t].copy(); D['fi']=D.f.map({f:i for i,f in enumerate(fs)}); D['nf']=D.is_screen_pass.isna().astype(int); print('no charting',D.groupby('season').nf.mean().round(3).to_dict())
AB=[-6,-3,-1,1,3,5,7,9,11,13,16,19,23,28,35]; YB=[0,2,4,7,12]; SB=[-10,-5,-2,1,4,9]; ZB=[4,8,12]
def one(n,k,i): H=np.zeros((n,k)); H[np.arange(n),i]=1; return H
def feats(d,cross=False,blank=None):
    n=len(d); a=np.digitize(d.air_yards,AB); m=d.mid.values; q=d.q.values.astype(int); z=np.digitize(a,ZB); c=d.complete_pass.fillna(0).values.astype(int); yb=np.where(c==1,1+np.digitize(d.yards_after_catch.fillna(3),YB),0); nf=d.nf.values.copy(); 
    if blank is not None: nf=np.maximum(nf,blank)
    ok=1-nf; g=lambda c_: d[c_].fillna(0).values*ok; r=(g('rd')).astype(int); s=np.digitize(d.air_yards-d.ydstogo.fillna(10),SB); con=g('is_contested_ball'); 
    L=[one(n,32,a*2+m),one(n,48,a*3+q),one(n,28,yb*4+z),one(n,24,r*4+z),one(n,14,s*2+m),np.c_[g('is_screen_pass'),g('is_play_action'),g('is_rpo'),con,g('is_catchable_ball'),nf,(d.wt.fillna(205).values-205)/20,g('is_play_action')*m,con*(z>=2),(d.down.fillna(1)>=3),(d.yardline_100.fillna(50)<=15),g('is_screen_pass')*(q==2),nf*(z==0),nf*(z==1)]]
    if cross: L+=[one(n,112,a*7+yb),one(n,42,(yb*3+q)*2+m)]
    return np.hstack(L).astype(np.float32)
has=D.f.notna().values; rng=np.random.default_rng(1); blank=(rng.random(len(D))<.12).astype(int)
def test(cross,C,mix=True):
    F=feats(D,cross); Fb=feats(D,cross,np.ones(len(D),int)); Ft=feats(D,cross,blank) if mix else F; P=np.zeros((len(D),13)); Q=np.zeros((len(D),13))
    for s in (2023,2024,2025):
        tr=has&(D.season!=s).values; te=(D.season==s).values; m=LogisticRegression(C=C,max_iter=300).fit(Ft[tr],D.fi[tr]); P[te]=m.predict_proba(F[te]); Q[te]=m.predict_proba(Fb[te])
    z=has&(D.season<2026).values; print(f'cross {cross} C {C} mix {mix}: loss {log_loss(D.fi[z],P[z],labels=range(13)):.3f} right {(P[z].argmax(1)==D.fi[z]).mean():.3f} | without charting: loss {log_loss(D.fi[z],Q[z],labels=range(13)):.3f} right {(Q[z].argmax(1)==D.fi[z]).mean():.3f}',flush=True); return P
P0=test(False,.3,False); P1=test(False,.3); P2=test(True,.3)
P=P2; cross=True; tr=has&(D.season<2026).values; m=LogisticRegression(C=.3,max_iter=500).fit(feats(D,cross,blank)[tr],D.fi[tr]); te=(D.season==2026).values; P[te]=m.predict_proba(feats(D[te],cross))
for i,f in enumerate(fs): X.loc[D.index,'g_'+f]=P[:,i]
X.to_pickle('/home/claude/nfl/role/X4.pkl'); json.dump({'fs':fs,'coef':np.round(m.coef_,2).tolist(),'b':np.round(m.intercept_,2).tolist(),'AB':AB,'YB':YB,'SB':SB,'ZB':ZB},open('/home/claude/nfl/role/route_model2.json','w')); import os; print('file',os.path.getsize('/home/claude/nfl/role/route_model2.json')//1024,'KB','columns',m.coef_.shape)
z=has&(D.season<2026).values; pz=P[z]; print('average chance given to the true route',pd.Series(pz[np.arange(z.sum()),D.fi[z].astype(int)],index=D.f[z].values).groupby(level=0).mean().round(2).to_dict()); print('2026 mix',dict(zip(fs,P[te].mean(0).round(3))),'2025 charted',D[(D.season==2025)&has].f.value_counts(normalize=True).round(3).to_dict())
