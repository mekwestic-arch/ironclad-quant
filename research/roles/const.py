import pandas as pd, numpy as np, warnings, json, pickle; warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression
import importlib.util, io, contextlib
fs=['out','dout','hitch','slant','cross','dig','go','post','corner','screen','swing','wheel','angle']
# ---- the guesser without crosses, trained on 2023-25, with a tenth of the throws missing their charting
src=open('/home/claude/nfl/role/small2.py').read().split('P0=test')[0]; ns={}; 
with contextlib.redirect_stdout(io.StringIO()): exec(compile(src,'s','exec'),ns)
D,X,feats,has,blank=ns['D'],ns['X'],ns['feats'],ns['has'],ns['blank']; tr=has&(D.season<2026).values; m=LogisticRegression(C=.3,max_iter=600).fit(feats(D,False,blank)[tr],D.fi[tr]); P=m.predict_proba(feats(D,False)); 
W=np.round(m.coef_-m.coef_.mean(0,keepdims=True),2); b=np.round(m.intercept_-m.intercept_.mean(),2); F=feats(D,False); Z=F@W.T+b; Q=np.exp(Z-Z.max(1,keepdims=True)); Q/=Q.sum(1,keepdims=True); print('rounding changes a chance by at most',np.abs(Q-P).max().round(4)); json.dump({'routes':fs,'w':W.tolist(),'b':b.tolist()},open('/home/claude/nfl/role/routes.json','w'),separators=(',',':'))
for i,f in enumerate(fs): X.loc[D.index,'g_'+f]=Q[:,i]
# out-of-season guesses for the finished seasons (for fair constants)
for s in (2023,2024,2025):
    t2=has&(D.season!=s).values&(D.season<2026).values; te=(D.season==s).values; k=LogisticRegression(C=.3,max_iter=300).fit(feats(D,False,blank)[t2],D.fi[t2]); X.loc[D.index[te],['g_'+f for f in fs]]=k.predict_proba(F[te])
X.to_pickle('/home/claude/nfl/role/X5.pkl')
g=['g_'+f for f in fs]; T=X[X.receiver_player_id.notna()&(X[g].sum(1)>0)]; db=len(X); c=T.complete_pass.fillna(0).values[:,None]; G=T[g].values; print('dropbacks',db)
lgG=(G*c).sum(0)/db; old=X.season<2026; To=T[T.season<2026]; O=np.stack([(To.f==f).values.astype(float) for f in fs],1); lgO=(O*To.complete_pass.fillna(0).values[:,None]).sum(0)/old.sum(); rate=(G*c).sum(0)/G.sum(0); base={q:(G[(T.pos==p).values].sum(0)/G[(T.pos==p).values].sum()) for q,p in (('W','WR'),('T','TE'),('R','RB'))}
r=lambda v,d=4: [round(float(x),d) for x in v]
print('RT_CPD =',{'g':r(lgG,5),'c':r(lgO,5)}); print('RT_CATCH =',r(rate,3)); print('RT_SHARE =',{k:r(v,4) for k,v in base.items()}); yr=(G*T.y.values[:,None]).sum(0)/G.sum(0); print('RT_YPT =',r(yr,2))
# ---- where he lines up
b0,w=pickle.load(open('/home/claude/nfl/role/slot_w.pkl','rb')); print('slot',round(b0,4),{k:round(v,4) for k,v in w.items()}); F3=pd.read_pickle('/home/claude/nfl/role/F3.pkl'); pm=F3[(F3.position=='WR')&(F3.n>=20)][['adot','mid','sh','m1','m2']].mean(); print('pm',pm.round(4).to_dict()); wr=F3[F3.position=='WR'].groupby('season')[['nb','cb','sf','lb','nd']].sum(); print((wr[['nb','cb','sf','lb']].div(wr.nd,axis=0)).round(4).to_string())
P=pd.read_pickle('/home/claude/nfl/role/r4.pkl'); W_=(P.pos=='WR')&P.u_RECY.notna()&(P.u_TGT>=3); print('vol',P.loc[W_,'u_TGT'].mean().round(4),P.loc[W_,'u_TGT'].std().round(4),'slot',P.loc[W_,'slot'].mean().round(4),P.loc[W_,'slot'].std().round(4)); print('slot as-of quantiles',P[W_&(P.ntg>=25)].slot.quantile([.05,.1,.25,.5,.75,.9,.95]).round(3).to_dict())
d=P[(P.pos=='WR')&P.u_REC.notna()&P.season.isin([2025,2026])]; print('lg REC WR 25-26',(d.receptions.sum()/d.u_REC.sum()).round(4) if 'receptions' in d else '')
