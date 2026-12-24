import pandas as pd,numpy as np
from scipy.stats import norm
from side import R as RP
R=pd.read_pickle('d/RA.pkl'); R['pf']=RP.pf; R=R[(R.S==2026)&R.m.isin(['PTS','REB','AST'])].copy(); R['k']=(R.line+.5).astype(int)
K=pd.read_pickle('d/K.pkl'); K=K[(K.bid>0)&(K.ask<100)&(K.off>=-60)&((K.ask-K.bid)<=6)]; K['mid']=(K.bid+K.ask)/200
L={k:sorted(zip(d.k,d.mid)) for k,d in K.groupby(['gid','pid','m'])}
lg=lambda p:np.log(p/(1-p)); sg=lambda x:1/(1+np.exp(-x)); out=[]
for r in R.itertuples():
    l=L.get((r.gid,r.pid,r.m))
    if not l: continue
    lo=[x for x in l if x[0]<r.k]; hi=[x for x in l if x[0]>r.k]; ex=[x for x in l if x[0]==r.k]
    if not lo or not hi: continue
    a,b=lo[-1],hi[0]; w=(r.k-a[0])/(b[0]-a[0])
    out.append((r.gid,r.m,r.k,r.over,r.pf,ex[0][1] if ex else np.nan,sg(lg(a[1])*(1-w)+lg(b[1])*w),norm.cdf(norm.ppf(a[1])*(1-w)+norm.ppf(b[1])*w),a[1]*(1-w)+b[1]*w,b[0]-a[0],a[1],b[1]))
D=pd.DataFrame(out,columns='g m k over dk ex logit probit linear gap pa pb'.split()); ll=lambda y,p:-(np.where(y,np.log(p),np.log(1-p))).mean()
print('can estimate share of lines',{m:round(len(D[D.m==m])/len(R[R.m==m]),2) for m in('PTS','REB','AST')})
for nm,d in[(m,D[(D.m==m)&D.ex.isna()]) for m in('PTS','REB','AST')]+[('PTS between 5-step strikes',D[(D.m=='PTS')&D.ex.isna()&(D.gap==5)]),('REB/AST 2-step',D[(D.m!='PTS')&D.ex.isna()&(D.gap==2)])]:
    if len(d)<50: print(nm,'few',len(d)); continue
    print(f'{nm:28} n={len(d)} hit {d.over.mean():.3f} | avg est logit {d.logit.mean():.3f} probit {d.probit.mean():.3f} linear {d.linear.mean():.3f} DK {d.dk.mean():.3f} | log loss logit {ll(d.over,d.logit):.4f} probit {ll(d.over,d.probit):.4f} linear {ll(d.over,d.linear):.4f} DK {ll(d.over,d.dk):.4f} | sd est-DK {(d.probit-d.dk).std()*100:.1f} mean {(d.probit-d.dk).mean()*100:+.1f}')
x=D[D.ex.notna()&(D.m!='PTS')]; print('\nwhere Kalshi DOES have the line (REB/AST), estimate vs real price: n',len(x),'probit bias',round((x.probit-x.ex).mean()*100,2),'c, typical miss',round((x.probit-x.ex).abs().mean()*100,2),'c, 90% within',round((x.probit-x.ex).abs().quantile(.9)*100,1))
# points: hide the middle strike of 3 and rebuild it from its neighbours 10 apart (harder than the real use, 5 apart)
z=[]
for (g,p,m),l in L.items():
    for a,b,c in zip(l,l[1:],l[2:]):
        w=(b[0]-a[0])/(c[0]-a[0]); z.append((m,c[0]-a[0],b[1],norm.cdf(norm.ppf(a[1])*(1-w)+norm.ppf(c[1])*w),sg(lg(a[1])*(1-w)+lg(c[1])*w)))
Z=pd.DataFrame(z,columns='m gap real probit logit'.split()); Z=Z[(Z.real>.25)&(Z.real<.75)]
for (m,g),d in Z.groupby(['m','gap']):
    if len(d)>200: print('hide the middle strike',m,'neighbours',g,'apart: n',len(d),'probit bias',round((d.probit-d.real).mean()*100,2),'typical miss',round((d.probit-d.real).abs().mean()*100,2),'| logit bias',round((d.logit-d.real).mean()*100,2),'miss',round((d.logit-d.real).abs().mean()*100,2))
