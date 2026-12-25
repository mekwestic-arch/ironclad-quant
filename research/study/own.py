# Our own chance, for matches Kalshi has not priced yet. Learned on 2022-2025, checked on 2026.
import numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
import statsmodels.api as sm
from proof import x, sg, C
from scipy.optimize import brentq
from sr import matchp
import json
sgn=lambda z:1/(1+np.exp(-z)); lam=np.where(x.sex=='m',1.45,1.85); srk=np.where(x.sex=='m',.7,.6)
G=np.linspace(.001,.999,1999); P3=G*G*(3-2*G); P5=G**3*(10-15*G+6*G*G)
def to5(z): p=sgn(z); s=np.interp(p,P3,G); q=np.interp(s,G,P5); q=np.clip(q,1e-5,1-1e-5); return np.log(q/(1-q))
F=pd.DataFrame({'elo':x.ze*lam,'sr':x.zs3*srk,'luck':x.luck,'surface':x.surface,'young':x.young,'old':-((x.age_a.fillna(26)-31).clip(0,7)-(x.age_b.fillna(26)-31).clip(0,7)),'idle':x.idle,'away':x.away,'rank':np.log(x.r2.fillna(600).clip(1,1200)/x.r1.fillna(600).clip(1,1200)),'rhythm':x.m14_a.clip(0,600)/200-x.m14_b.clip(0,600)/200,'newer':(x.na_<60)*1.-(x.nb_<60)*1.},index=x.index)
ok=(x.wo==0)&(x.lv>=2); tr=ok&x.dt.between('2022-01-01','2025-12-31'); te=ok&(x.dt>='2026-01-01'); ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
b5=(x.bo==5).values
def fit(cols,sx=None,L=None,l2=0):
    out={}
    for s in 'mw':
        m=tr&(x.sex==s)&~b5; r=sm.Logit(x.y[m],F[cols][m]).fit(disp=0); out[s]=np.asarray(r.params); 
    z=np.where(x.sex=='m',F[cols].values@out['m'],F[cols].values@out['w']); z=np.where(b5,to5(z),z); return out,z
for cols in (['elo'],['sr'],['elo','sr'],['elo','sr','rank'],['elo','sr','rank','luck','surface','young','idle'],['elo','sr','rank','luck','surface','young','old','idle','away','rhythm','newer']):
    o,z=fit(cols); r=[]
    for s in 'mw': m=te&(x.sex==s); r.append(f"{s} {ll(sgn(z[m]),x.y[m]):.5f}"); k=m&(x.zc.notna()); r.append(f"(priced {ll(sgn(z[k]),x.y[k]):.5f} vs close {ll(x.pc[k],x.y[k]):.5f})")
    k=te&b5; r.append(f"bo5 {ll(sgn(z[k]),x.y[k]):.5f}"); print(cols,' '.join(r))
print({s:dict(zip(cols,v.round(4))) for s,v in o.items()})
m=te; b=pd.cut(sgn(z[m]),np.arange(0,1.01,.1)); print(pd.DataFrame({'p':sgn(z[m]),'y':x.y[m]}).groupby(b).agg(n=('y','size'),p=('p','mean'),y=('y','mean')).round(3).T.to_string())
# constants for the JS engine
from elo import E; from sr import SR
K={}
for s in 'mw': e=SR(s); K[s]={'elo':{k:float(v) for k,v in np.load(f'elo_{s}.npy',allow_pickle=True).item().items()},'sr':{k:float(v) for k,v in np.load(f'sr_{s}.npy',allow_pickle=True).item().items()},'mu':[float(v) for v in e.mu]}
json.dump(K,open('const.json','w')); print(json.dumps(K))
c=['i','sex','lv','t','ze','zs3','zs','spa','spb','Oe','luck','points','surface','young','idle','rest_a','rest_b','m14_a','m14_b','form_a','form_b','streak_a','streak_b','lret_a','lret_b','h2r','h2n','h2w','age_a','age_b','na_','nb_','km','bid','ask','y','zc','dt']; u=x[(x.dt>='2025-01-01')&(x.lv>=1)][c].copy(); u.to_csv('/home/claude/ten/study/check.csv',index=False); print(len(u))
