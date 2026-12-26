import numpy as np,pandas as pd
X=pd.read_pickle('/home/claude/llm/nba/health.pkl'); NORM={'PTS':('PTS',20),'REB':('REB',8),'AST':('AST',5),'3PM':('PTS',20)}; W0={'PTS':.112,'REB':.101,'AST':.125,'3PM':.104}
def ols(X,y,w,g):
    X=np.column_stack([np.ones(len(y))]+X); W=w[:,None]; A=np.linalg.inv(X.T@(X*W)); b=A@(X.T@(w*y)); u=y-X@b; s=pd.DataFrame(X*(w*u)[:,None]).groupby(np.asarray(g)).sum().values; V=A@(s.T@s)@A; return b,b/np.sqrt(np.diag(V))
for s in ('PTS','REB','AST','3PM'):
    k,nn=NORM[s]; x=X[X['u'+s]>=(4 if s=='PTS' else 1.5 if s!='3PM' else .8)]; f,b,l=x['f'+k].values/nn,x['b'+k].values/nn,x['l'+k].values/nn; u=x['u'+s].values; r=(x['y'+s]/x['u'+s]-1).values; tr=(x.S<2026).values; te=~tr; g=x.gid.values
    print(s,'rows',tr.sum(),te.sum(),'| average missing',f[tr].mean().round(2),'back',b[tr].mean().round(2),'(units of',nn,k,')')
    c1,t1=ols([l[tr]],r[tr],u[tr],g[tr]); c2,t2=ols([f[tr]],r[tr],u[tr],g[tr]); c3,t3=ols([f[tr],b[tr]],r[tr],u[tr],g[tr]); c4,t4=ols([(f-b)[tr]],r[tr],u[tr],g[tr]); q3,z3=ols([f[te],b[te]],r[te],u[te],g[te])
    print(f'   site today: x{c1[1]:.3f} (t {t1[1]:.0f}) const {c1[0]:+.3f} | by his own games: x{c2[1]:.3f} (t {t2[1]:.0f}) const {c2[0]:+.3f} | missing x{c3[1]:.3f} (t {t3[1]:.0f}), back x{c3[2]:.3f} (t {t3[2]:.0f}), const {c3[0]:+.3f} | net x{c4[1]:.3f} (t {t4[1]:.0f}) const {c4[0]:+.3f} | this season: missing x{q3[1]:.3f} (t {z3[1]:.0f}), back x{q3[2]:.3f} (t {z3[2]:.0f}), const {q3[0]:+.3f}')
    y=x['y'+s].values; e0=((y-u)**2/u)[te].mean(); 
    def gain(p): d=((y-u)**2-(y-u*(1+p))**2)/u; d=d[te]; G=pd.Series(d).groupby(g[te]).sum(); return f'{100*d.mean()/e0:+.2f}% (t {G.sum()/np.sqrt((G**2).sum()):.1f})'
    print('   this season, better than his plain average by: site today',gain(W0[s]*l),'| missing by his own games',gain(c2[1]*f),'| missing and back',gain(c3[1]*f+c3[2]*b),'| the same with one weight',gain(c4[1]*(f-b)),'| site weight, missing minus back',gain(W0[s]*(f-b)))
    for t,m in (('nobody missing, 15%+ of a star back',(f<.05)&(b>.4)),('nobody missing, nobody back',(f<.05)&(b<.1)),('lots missing',f>1.)):
        m2=m&te; m1=m&tr; print(f'      {t:38s} past seasons {100*((y*m1).sum()/(u*m1).sum()-1):+.1f}% (n {m1.sum()}), this season {100*((y*m2).sum()/(u*m2).sum()-1):+.1f}% (n {m2.sum()}); new formula says {100*((u*(c3[1]*f+c3[2]*b)*m2).sum()/(u*m2).sum()):+.1f}%')
