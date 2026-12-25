# "Better on points than on results": players who won more points than their wins show. Measured several ways, against both price sources.
import numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
import statsmodels.api as sm
from sr import matchp, setwin
import numba as nb
x=pd.read_pickle('x.pkl').set_index('i',drop=False); x=x[~x.index.duplicated()].sort_values('t',kind='stable'); k=pd.read_pickle('k.pkl'); k=k[~k.index.duplicated()]; x['bid']=k.bid; x['ask']=k.ask; x['km']=(k.bid+k.ask)/200
ok=x.svpta.notna()&(x.svpta>=20)&(x.svptb>=20)&(x.ret==0)&(x.wo==0)
sa=((x.w1a+x.w2a)/x.svpta).where(ok).values; sb=((x.w1b+x.w2b)/x.svptb).where(ok).values; tot=(x.svpta+x.svptb).where(ok).values
pw=((x.w1a+x.w2a+x.svptb-x.w1b-x.w2b)/(x.svpta+x.svptb)).where(ok).values   # share of all points won
# breakpoints: won on return / faced, saved
bpA=((x.bpfb-x.bpsb)/x.bpfb.where(x.bpfb>0)).where(ok).values; bpB=((x.bpfa-x.bpsa)/x.bpfa.where(x.bpfa>0)).where(ok).values
@nb.njit
def exp_win(sa,sb,bo,ok):
    o=np.full(len(sa),np.nan)
    for i in range(len(sa)):
        if ok[i]: o[i]=matchp(min(max(sa[i],.3),.92),min(max(sb[i],.3),.92),bo[i])
    return o
ew=exp_win(np.nan_to_num(sa),np.nan_to_num(sb),x.bo.values.astype(np.int64),ok.values)
a=x.a.values+np.where(x.sex=='w',10**8,0); b=x.b.values+np.where(x.sex=='w',10**8,0); ids={v:i for i,v in enumerate(pd.unique(np.r_[a,b]))}; ia=np.array([ids[v] for v in a]); ib=np.array([ids[v] for v in b]); y=x.y.values; day=x.t.values/864e5; gs=(x.g1/(x.g1+x.g2)).fillna(.5).values
@nb.njit
def roll(ia,ib,y,ew,pw,gs,ok,day,n,H):   # exponential averages over a player's last matches with stats
    N=len(ia); L=np.zeros(n); W=np.zeros(n); G=np.zeros(n); o=np.full((N,2,3),np.nan); dc=1-1/H; ld=np.full(n,-1e9)
    for i in range(N):
        for s in range(2):
            p=ia[i] if s==0 else ib[i]; dk=.5**((day[i]-ld[p])/365) if ld[p]>-1e8 else 0
            if W[p]*dk>=2.5: o[i,s,0]=L[p]/(W[p]+4/dk if dk>0 else 1e9); o[i,s,1]=W[p]*dk; o[i,s,2]=G[p]/(W[p]+4/dk)
        if ok[i]:
            for s in range(2):
                p=ia[i] if s==0 else ib[i]; dk=.5**((day[i]-ld[p])/365) if ld[p]>-1e8 else 0; res=(y[i]-ew[i]) if s==0 else (ew[i]-y[i]); L[p]=L[p]*dk*dc+res; W[p]=W[p]*dk*dc+1; g=(gs[i]-.5)-1.9*(pw[i]-.5); G[p]=G[p]*dk*dc+(g if s==0 else -g); ld[p]=day[i]
    return o
if __name__=='__main__':
    lam=np.where(x.sex=='m',1.45,1.85); x['points']=(x.zs3*np.where(x.sex=='m',.7,.6)-x.ze*lam); D={}
    for H in (6,12,25): o=roll(ia,ib,y,np.nan_to_num(ew),np.nan_to_num(pw),gs,ok.values,day,len(ids),float(H)); x[f'luck{H}']=o[:,0,0]-o[:,1,0]; x[f'gl{H}']=o[:,0,2]-o[:,1,2]
    kz=np.log(x.km/(1-x.km)); S=[('kalshi H1',x.km.between(.02,.98)&((x.ask-x.bid)<=6)&(x.dt<'2026-06-15'),kz),('kalshi H2',x.km.between(.02,.98)&((x.ask-x.bid)<=6)&(x.dt>='2026-06-15'),kz),('pin 21-May25',x.zc.notna()&(x.dt<'2025-06-01'),x.zc),('pin since',x.zc.notna()&(x.dt>='2025-06-01'),x.zc)]
    for nm,m,off in S:
        for lv,l in (('tour',x.lv>=2),('2nd',x.lv==1)):
            r=[]
            for c in ('points','luck6','luck12','luck25','gl12','gl25'):
                q=m&l&x[c].notna()&(x.wo==0); f=x[c][q]; X=np.c_[off[q],f/f.std()]; t=sm.Logit(x.y[q],X).fit(disp=0); r.append(f'{c} {np.asarray(t.params)[1]:+.3f} (t {np.asarray(t.tvalues)[1]:+.1f})')
            print(nm,lv,q.sum(),' | '.join(r))
    # size: quarters of the best version
    for nm,m,off in S:
        for c in ('points','luck12'):
            for lv,l in (('tour',x.lv>=2),('all',x.lv>=1)):
                q=m&l&x[c].notna()&(x.wo==0); d=x[q]; s=np.where(d[c]*(1 if c=='points' else -1)>0,1,-1); mag=d[c].abs(); p=1/(1+np.exp(-off[q])); P=np.where(s>0,p,1-p); Y=np.where(s>0,d.y,1-d.y); e=mag.rank(pct=True); r=[]
                for lo,hi in ((0,.5),(.5,.8),(.8,.9),(.9,1)):
                    z=(e>lo)&(e<=hi); t=f'{100*(Y[z]-P[z]).mean():+.1f}±{100*np.sqrt((P[z]*(1-P[z])).sum())/z.sum():.1f}'
                    if 'kalshi' in nm: A=np.where(s>0,d.ask,100-d.bid)/100; f=.07*A*(1-A); t+=f' roi {100*((Y-A-f)/(A+f))[z].mean():+.1f}'
                    r.append(t)
                print(nm,c,lv,q.sum(),'side with more points than results, by strength:',' | '.join(r))
