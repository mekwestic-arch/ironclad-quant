# More hidden facts, each judged ONLY on Pinnacle's prices before June 2025 (tour matches), on top of the five already found.
import numpy as np, pandas as pd, json, numba as nb, warnings; warnings.filterwarnings('ignore')
import statsmodels.api as sm
from proof import x, pin, kal, sg, kz, C, learn, table, line, tour
from luck import ia, ib, ok, ew, pw, day, ids, y
n=len(ids)
raw={}
for l in open('master.jsonl'):
    r=json.loads(l); raw[r['i']]=(r['sets'],r.get('en'),(r.get('e') or {}).get('id'))
S=[raw[i][0] for i in x.index]; EN=[raw[i][1] or (None,None) for i in x.index]
ga=np.array([sum(min(q[0],7) for q in s if q[0]<20) for s in S],float); tbw=np.array([sum(1 for q in s if q[0]==7 and q[1]==6) for s in S]); tbl=np.array([sum(1 for q in s if q[1]==7 and q[0]==6) for s in S]); dec=np.array([1 if (len(s)==3 and b==3) or (len(s)==5) else 0 for s,b in zip(S,x.bo)])
p0=x.pc.where(x.pc.notna(),x.po).values; mk=np.where(np.isfinite(p0),y-p0,np.nan)
bpA=((x.bpfb-x.bpsb)).where(ok).fillna(0).values; bnA=x.bpfb.where(ok).fillna(0).values; bpB=((x.bpfa-x.bpsa)).where(ok).fillna(0).values; bnB=x.bpfa.where(ok).fillna(0).values
@nb.njit
def ex(ia,ib,num,den,day,n,H,pr):  # num: first player's surplus, den: weight; shrunk average before the match
    N=len(ia); a=np.zeros(n); w=np.zeros(n); ld=np.full(n,-1e9); o=np.zeros((N,2)); dc=1-1/H
    for i in range(N):
        for s in range(2):
            p=ia[i] if s==0 else ib[i]; dk=.5**((day[i]-ld[p])/365) if ld[p]>-1e8 else 0; o[i,s]=a[p]*dk/(w[p]*dk+pr)
        if den[i]>0 and np.isfinite(num[i]):
            for s in range(2):
                p=ia[i] if s==0 else ib[i]; dk=.5**((day[i]-ld[p])/365) if ld[p]>-1e8 else 0; a[p]=a[p]*dk*dc+(num[i] if s==0 else -num[i]); w[p]=w[p]*dk*dc+den[i]; ld[p]=day[i]
    return o
one=np.ones(len(x)); f={}
o=ex(ia,ib,np.nan_to_num(mk,nan=np.nan),np.where(np.isfinite(mk),1.,0.),day,n,12.,6.); f['beat the price lately']=o[:,0]-o[:,1]
o=ex(ia,ib,np.nan_to_num(mk,nan=np.nan),np.where(np.isfinite(mk),1.,0.),day,n,60.,15.); f['beat the price long run']=o[:,0]-o[:,1]
o=ex(ia,ib,(tbw-tbl).astype(float),(tbw+tbl).astype(float),day,n,14.,8.); f['tiebreak record']=o[:,0]-o[:,1]
o=ex(ia,ib,np.where(dec>0,2*y-1,0.),dec.astype(float),day,n,14.,8.); f['deciding set record']=o[:,0]-o[:,1]
rA=np.where(bnA>0,bpA-.41*bnA,0.)-np.where(bnB>0,bpB-.41*bnB,0.); o=ex(ia,ib,rA,(bnA+bnB),day,n,14.,60.); f['break points']=o[:,0]-o[:,1]
f['qualifier']=np.array([(e[0] in ('Q',))*1-(e[1] in ('Q',))*1 for e in EN]); f['lucky loser']=np.array([(e[0]=='LL')*1-(e[1]=='LL')*1 for e in EN]); f['wild card']=np.array([(e[0]=='WC')*1-(e[1]=='WC')*1 for e in EN])
r1=x.r1.fillna(700).clip(1,1500); r2=x.r2.fillna(700).clip(1,1500); f['ranking']=np.log(r2/r1); f['top 10 name']=(r1<=10)*1-(r2<=10)*1
lam=np.where(x.sex=='m',1.45,1.85); srk=np.where(x.sex=='m',.7,.6); f['our ratings against price']=(.5*x.ze*lam+.5*x.zs3*srk)-x.zc.where(x.zc.notna(),kz); f['ratings x five sets']=f['our ratings against price']*(x.bo==5); f['price x five sets']=x.zc.where(x.zc.notna(),kz)*(x.bo==5)
f['tall on fast']=((x.ht_a.where(x.ht_a.between(150,225)).fillna(184)-x.ht_b.where(x.ht_b.between(150,225)).fillna(184))/10*(x.sex=='m')*x.sf.isin(['G','I'])); f['serve x bad returner']=((x.Sa*-x.Rb)-(x.Sb*-x.Ra))*100; f['played yesterday']=(x.rest_a<1.3)*1-(x.rest_b<1.3)*1; f['matches in 30 days']=(x.c30_a.clip(0,12)-x.c30_b.clip(0,12)); f['lost early last time']=(x.streak_a<=-2)*1-(x.streak_b<=-2)*1; f['on a run']=(x.streak_a>=5)*1-(x.streak_b>=5)*1; f['retired']=(x.lret_a<21)*1-(x.lret_b<21)*1; f['lefty']=(x.hand_a=='L')*1-(x.hand_b=='L')*1; f['few matches known']=(x.na_<60)*1-(x.nb_<60)*1; f['heavy']=x.heavy; f['old']=((x.age_a.fillna(26)-31).clip(0,7)-(x.age_b.fillna(26)-31).clip(0,7)); f['h2h']=x.h2r
f['match time']=(x.m14_a.clip(0,900)-x.m14_b.clip(0,900))/200
F=pd.DataFrame({k:np.asarray(v,float) for k,v in f.items()},index=x.index)
if __name__=='__main__':
    m=pin&tour; m2=x.zc.notna()&(x.wo==0)&(x.dt>='2025-06-01')&tour; km=kal&tour; r=[]
    for c in F:
        o=[]
        for q,off in ((m,x.zc),(m2,x.zc),(km,kz)): t=sm.Logit(x.y[q],np.c_[off[q],x[C][q],F[c][q].fillna(0)/F[c][m].std()]).fit(disp=0); o+= [np.asarray(t.params)[-1],np.asarray(t.tvalues)[-1]]
        r.append([c]+o)
    print(pd.DataFrame(r,columns=['fact','pin before b','t','pin since b','t ','kalshi b','t  ']).round(3).sort_values('t',key=abs,ascending=False).to_string())
