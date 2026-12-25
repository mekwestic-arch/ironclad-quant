import numpy as np, pandas as pd, statsmodels.api as sm, warnings; warnings.filterwarnings('ignore')
x=pd.read_pickle('x.pkl'); k=pd.read_pickle('k.pkl'); x=x.set_index('i',drop=False); x['km']=(k.bid+k.ask)/200; x['sp']=k.ask-k.bid; x['kb']=k.bid; x['ka']=k.ask
for z in 'ab': x['ht_'+z]=x['ht_'+z].where(x['ht_'+z].between(150,225))
q=x[(x.wo==0)&(x.zc.notna()|x.km.notna())].copy()
# plain facts, each roughly in units a person can read
f=pd.DataFrame(index=q.index); lam=np.where(q.sex=='m',1.45,1.85)
f['points']=(q.zs3*np.where(q.sex=='m',.7,.6)-q.ze*lam)                       # better on points than on results
f['surface']=q.Oe*lam                                                          # rating on this surface above his own average
f['young']=((25-q.age_a.fillna(25)).clip(0,6)-(25-q.age_b.fillna(25)).clip(0,6))
f['old']=((q.age_a.fillna(26)-31).clip(0,7)-(q.age_b.fillna(26)-31).clip(0,7))
f['form']=(q.form_a-q.form_b)*10
f['away']=(q.rest_a>60).astype(int)-(q.rest_b>60)                              # first match back after two months
f['idle']=(q.rest_a.between(21,60)).astype(int)-(q.rest_b.between(21,60))
f['rhythm']=(q.m14_a.clip(0,600)-q.m14_b.clip(0,600))/200                      # hours on court in the last two weeks
f['tired']=(q.m1_a>=165).astype(int)-(q.m1_b>=165)
f['heavy']=(q.m3_a>=330).astype(int)-(q.m3_b>=330)
f['retired']=(q.lret_a<21).astype(int)-(q.lret_b<21)
f['h2h']=q.h2r; f['lefty']=(q.hand_a=='L').astype(int)-(q.hand_b=='L')
f['short']=np.where(q.sex=='w',(q.ht_b.fillna(174)-q.ht_a.fillna(174))/10,0)
f['new']=((q.na_<60).astype(int)-(q.nb_<60))
q['off']=q.zc.where(q.zc.notna(),np.log(q.km/(1-q.km)))
def fit(m,off): 
    X=np.c_[off[m],f[m].values]; r=sm.Logit(q.y[m],X).fit(disp=0); return pd.DataFrame({'b':np.asarray(r.params),'t':np.asarray(r.tvalues)},index=['price']+list(f.columns))
if __name__=='__main__':
    pin=q.zc.notna()&(q.dt<'2025-06-01'); kal=q.km.between(.02,.98)&(q.sp<=6); kz=np.log(q.km/(1-q.km)); late=q.zc.notna()&(q.dt>='2025-06-01')
    T=pd.concat({n:fit(m,o) for n,m,o in (('pinnacle 22-May25',pin,q.zc),('pin tour',pin&(q.lv>=2),q.zc),('pinnacle Jun25+',late,q.zc),('kalshi',kal,kz),('kalshi tour',kal&(q.lv>=2),kz),('kalshi 2nd',kal&(q.lv==1),kz))},axis=1); print(T.round(3).to_string()); print(pin.sum(),late.sum(),kal.sum())
