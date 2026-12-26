import numpy as np,pandas as pd,warnings; warnings.filterwarnings('ignore')
exec(open('/home/claude/llm/qbfit.py').read().split("V={'today'")[0].replace("print(","(lambda *a,**k:None)("))
w2=np.clip(sh,.05,1)**2
def ols(X,y,w,g):
    X=np.column_stack([np.ones(len(y))]+X); W=w[:,None]; A=np.linalg.inv(X.T@(X*W)); b=A@(X.T@(w*y)); u=y-X@b; s=pd.DataFrame(X*(w*u)[:,None]).groupby(np.asarray(g)).sum().values; V=A@(s.T@s)@A; return b,b/np.sqrt(np.diag(V))
for s in ('PASS','ATT','CMP','PTD'):
    c,H,k=M[s]; y=Q[c].clip(lower=0).fillna(0).values.astype(float); u,n=usual(y,w2,H,k); m=Q.start.values&(sea>=2020)&np.isfinite(u)&(n>1)&Q.vt.notna().values&Q.bt.notna().values; r=y[m]/u[m]-1; vt=Q.vt.values[m]; bt=Q.bt.values[m]; g=Q.ord.values[m]
    for t,mm in (('2020-25',sea[m]<=2025),('2026',sea[m]==2026)):
        b,tt=ols([vt[mm],bt[mm]],r[mm],u[m][mm],g[mm]); b1,t1=ols([(vt-bt)[mm]],r[mm],u[m][mm],g[mm]); print(s,t,'n',mm.sum(),'missing',round(b[1],2),f'(t {tt[1]:.1f})','back',round(b[2],2),f'(t {tt[2]:.1f})','| missing minus back',round(b1[1],2),f'(t {t1[1]:.1f}), constant {b1[0]:+.3f}','| average missing',vt[mm].mean().round(3),'back',bt[mm].mean().round(3))
