import numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
import statsmodels.api as sm, luck
from luck import x, roll, ia, ib, y, ew, pw, gs, ok, day, ids
o=roll(ia,ib,y,np.nan_to_num(ew),np.nan_to_num(pw),gs,ok.values,day,len(ids),12.); x['luck']=np.nan_to_num(o[:,0,0]-o[:,1,0]); x['lua']=o[:,0,0]; x['lub']=o[:,1,0]
lam=np.where(x.sex=='m',1.45,1.85); srk=np.where(x.sex=='m',.7,.6); x['points']=x.zs3*srk-x.ze*lam; x['surface']=x.Oe*lam; x['young']=((25-x.age_a.fillna(25)).clip(0,6)-(25-x.age_b.fillna(25)).clip(0,6)); x['idle']=(x.rest_a.between(21,60)).astype(int)-(x.rest_b.between(21,60)); x['away']=(x.rest_a>60).astype(int)-(x.rest_b>60); x['heavy']=(x.m3_a>=330).astype(int)-(x.m3_b>=330)
kz=np.log(x.km/(1-x.km)); kal=x.km.between(.02,.98)&((x.ask-x.bid)<=6)&(x.wo==0); pin=x.zc.notna()&(x.wo==0)&(x.dt<'2025-06-01')
def sg(z): return 1/(1+np.exp(-z))
def show(nm,q,adj,p):
    s=np.where(adj>0,1,-1); P=np.where(s>0,p,1-p); Y=np.where(s>0,x.y[q],1-x.y[q]); A=np.where(s>0,x.ask[q],100-x.bid[q])/100; f=.07*A*(1-A); R=(Y-A-f)/(A+f); e=np.abs(adj); r=[]
    for lo,hi in ((0,.01),(.01,.02),(.02,.03),(.03,.2),(.02,.2)):
        z=(e>=lo)&(e<hi)
        if z.sum()>60: r.append(f'{100*lo:.0f}-{100*hi:.0f}: n={z.sum()} said {100*e[z].mean():.1f} got {100*(Y[z]-P[z]).mean():+.1f}±{100*np.sqrt((P[z]*(1-P[z])).sum())/z.sum():.1f} roi {100*R[z].mean():+.1f}±{100*R[z].std()/np.sqrt(z.sum()):.1f}')
    print(nm,' | '.join(r))
if __name__=='__main__':
    for cols in (['points'],['points','luck'],['points','luck','surface','young','idle'],['luck','surface','young','idle','away','heavy']):
        print('\n',cols)
        for lv,l in (('tour',x.lv>=2),('2nd tier',x.lv==1),('both',x.lv>=1)):
            m=(pin&l); w=sm.Logit(x.y[m],np.c_[x.zc[m],x[cols][m]]).fit(disp=0); c=np.asarray(w.params)[1:]; print(lv,'learned on',m.sum(),dict(zip(cols,c.round(3))),'t',np.asarray(w.tvalues)[1:].round(1))
            for h,hh in (('H1',x.dt<'2026-06-15'),('H2',x.dt>='2026-06-15'),('all',x.dt>'2000')):
                q=kal&l&hh; z=kz[q].values; p=sg(z); n=sg(z+(x[cols][q].values@c)); y_=x.y[q].values; ll=lambda p:-(y_*np.log(p)+(1-y_)*np.log(1-p)).mean(); show(f'  {lv} {h} ll {ll(p):.5f} -> {ll(n):.5f}',q,n-p,p)
