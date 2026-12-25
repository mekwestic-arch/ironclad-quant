import numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore'); import reg
from scipy.optimize import minimize
x0=pd.read_pickle('x.pkl'); sg=lambda z:1/(1+np.exp(-z)); ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
for z in 'ab': x0['ht_'+z]=x0['ht_'+z].where(x0['ht_'+z].between(150,225))
q=x0[x0.zc.notna()&(x0.wo==0)]; F=reg.feats(q); keep=['sr','elo','surf','rank','age','young','rust','rust90','cold','m3','m7','m14','long1','b2b','form','streak','retd','h2h','ht','lefty','exp']; F=F[keep]/F[keep].std()
def fit(X,off,y,lam):
    def f(w): z=off+X@w[1:]+0+w[0]*off; p=sg(z); g=X.T@(p-y)/len(y)+lam*w[1:]; return ll(np.clip(p,1e-9,1-1e-9),y)+lam*(w[1:]**2).sum()/2+lam*w[0]**2/2, np.r_[((p-y)*off).mean()+lam*w[0],g]
    return minimize(f,np.zeros(X.shape[1]+1),jac=True,method='L-BFGS-B').x
if __name__=="__main__":
  for lvn,m in (('tour',q.lv>=2),('challenger',q.lv==1),('itf',q.lv==0),('all',q.lv>=0)):
      for sex in 'mw':
          for (a,b) in ((q.yr<=2024,q.yr>=2025),(q.yr>=2025,q.yr<=2024)):
              tr=(m&(q.sex==sex)&a).values; te=(m&(q.sex==sex)&b).values; X=F.values; y=q.y.values; o=q.zc.values; w=fit(X[tr],o[tr],y[tr],.004); z=o[te]*(1+w[0])+X[te]@w[1:]; p=sg(z); c=sg(o[te]); adj=p-c; Y=y[te]
              s=np.sign(adj); e=np.abs(adj); hit=np.where(s>0,Y,1-Y); pr=np.where(s>0,c,1-c); r=[]
              for lo,hi in ((0,.01),(.01,.02),(.02,.03),(.03,.05),(.05,1)):
                  k=(e>=lo)&(e<hi); 
                  if k.sum()>50: r.append(f'{100*lo:.0f}-{100*hi:.0f}pt n={k.sum()} said {100*(e[k]).mean():.1f} got {100*(hit[k]-pr[k]).mean():+.1f}±{100*np.sqrt((pr[k]*(1-pr[k])).sum())/k.sum():.1f}')
              print(lvn,sex,'train','22-24' if a.iloc[0] else '25-26','ll close',round(ll(c,Y),5),'with facts',round(ll(p,Y),5),'|',' | '.join(r))
      w=None
