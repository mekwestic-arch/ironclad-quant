# Every 1-, 2- and 3-fact combination at Kalshi's own prices, against what pure luck would show when you look at that many.
import numpy as np, pandas as pd, json, gzip, itertools, time, warnings; warnings.filterwarnings('ignore')
x=pd.read_pickle('x.pkl').set_index('i',drop=False); k=pd.read_pickle('k.pkl'); j=x.loc[k.index].copy(); j=j[~j.index.duplicated()]; k=k[~k.index.duplicated()]
for c in ('bid','ask','b24','a24','b12','a12','b6','a6','b3','a3'): j[c]=k[c]
j['m']=(j.bid+j.ask)/200; j=j[((j.ask-j.bid)<=6)&j.m.between(.02,.98)&(j.wo==0)]
ec={}; 
for r in json.load(gzip.open('/home/claude/ten/raw/espn.json.gz')) if False else []: pass
lam=np.where(j.sex=='m',1.45,1.85); srk=np.where(j.sex=='m',.7,.6)
def side(s):
    a,b=('a','b') if s==1 else ('b','a'); f=pd.DataFrame(index=j.index); p=j.m if s==1 else 1-j.m; q=j
    ask=(j.ask if s==1 else 100-j.bid)/100; mod=1/(1+np.exp(-s*(.5*j.ze*lam+.5*j.zs3*srk))); f['p<20']=p<.2; f['p20-40']=p.between(.2,.4); f['p40-60']=p.between(.4,.6); f['p60-80']=p.between(.6,.8); f['p80+']=p>.8
    f['men']=q.sex=='m'; f['women']=q.sex=='w'; f['slam']=q.lv==4; f['1000']=q.lv==3; f['tour']=q.lv==2; f['challenger']=q.lv==1; f['hard']=q.sf=='H'; f['clay']=q.sf=='C'; f['indoor']=q.sf=='I'; f['grass']=q.sf=='G'; f['qualifying']=q.rd<=3; f['first round']=q.rd.isin([4,5,6])&(q.rd==q.groupby(['sex','ev',q.dt.dt.to_period('W')]).rd.transform('min').clip(4,6)); f['QF or later']=q.rd>=9
    f['ratings like him 3+']=(mod-p)>.03; f['ratings against 3+']=(mod-p)<-.03; sv=q['sp'+a]; f['strong serve matchup']=(sv-sv.groupby([q.sex,q.sf]).transform('mean'))>.02; rt=1-q['sp'+b]; f['strong return matchup']=(rt-rt.groupby([q.sex,q.sf]).transform('mean'))>.02
    f['weak returner opposite']=q['R'+b]<q.groupby(['sex','lv'])['R'+b].transform(lambda z:z.quantile(.25)); f['weak server opposite']=q['S'+b]<q.groupby(['sex','lv'])['S'+b].transform(lambda z:z.quantile(.25)); f['surface suits him']=s*q.Oe>.12; f['surface against']=s*q.Oe<-.12
    d=q['form_'+a]-q['form_'+b]; f['better form']=d>.03; f['worse form']=d<-.03; f['4+ wins in a row']=q['streak_'+a]>=4; f['lost last 2+']=q['streak_'+a]<=-2; f['opp lost last 2+']=q['streak_'+b]<=-2; f['opp 4+ wins']=q['streak_'+b]>=4
    f['h2h ahead']=s*q.h2w>0; f['h2h behind']=s*q.h2w<0; f['under 22']=q['age_'+a]<22; f['over 32']=q['age_'+a]>32; f['opp over 32']=q['age_'+b]>32; f['opp under 22']=q['age_'+b]<22; f['5+ yrs younger']=q['age_'+b]-q['age_'+a]>5
    f['long match last']=q['m1_'+a]>=150; f['opp long match last']=q['m1_'+b]>=150; f['heavy 3 days']=q['m3_'+a]>=300; f['opp heavy 3 days']=q['m3_'+b]>=300; f['off 3+ weeks']=q['rest_'+a]>21; f['opp off 3+ weeks']=q['rest_'+b]>21; f['busy 2 weeks']=q['m14_'+a]>=600; f['opp busy 2 weeks']=q['m14_'+b]>=600
    f['retired lately']=q['lret_'+a]<30; f['opp retired lately']=q['lret_'+b]<30; f['lefty']=q['hand_'+a]=='L'; f['opp lefty']=q['hand_'+b]=='L'; h=q['ht_'+a]-q['ht_'+b]; f['taller 8cm+']=h>=8; f['shorter 8cm+']=h<=-8; r1=q['r1' if s==1 else 'r2'].fillna(900); r2=q['r2' if s==1 else 'r1'].fillna(900); f['ranked higher']=r1<r2; f['better rank but underdog']=(r1<r2)&(p<.5); f['opp outside 150']=r2>150
    for t in ('24','12','3'): mv=s*(j.m-(j['b'+t]+j['a'+t])/200); f[f'price up 3+ in {t}h']=mv>.03; f[f'price down 3+ in {t}h']=mv<-.03
    return f.fillna(False).astype(bool),p.values,ask.values,(j.y if s==1 else 1-j.y).values
A,B=side(1),side(-1); F=pd.concat([A[0],B[0]]); P=np.r_[A[1],B[1]]; K=np.r_[A[2],B[2]]; Y=np.r_[A[3],B[3]]; n=len(j); H=np.tile((j.dt.rank(pct=True)>.5).values,2); fee=.07*K*(1-K); ROI=(Y-K-fee)/(K+fee); cols=list(F.columns)
print('matches',n,'flags',len(cols),j.dt.min(),j.dt[j.dt.rank(pct=True)>.5].min(),j.dt.max())
if __name__=='__main__':
    X=F.values.astype(np.float32); V=(P*(1-P)).astype(np.float32); rng=np.random.default_rng(3); S=160; U=rng.random((n,S))<P[:n,None]; sim=np.r_[U,~U].astype(np.float32)-P[:,None].astype(np.float32); R=np.c_[(Y-P).astype(np.float32),sim]; t0=time.time(); best=np.zeros(S+1); rows=[]; low=np.zeros(S+1)
    def take(names,M):    # M: rows x flags already ANDed
        cnt=M.sum(0); v=M.T@V; ok=(cnt>=250)
        if not ok.any(): return
        z=(M[:,ok].T@R)/np.sqrt(v[ok])[:,None]; np.maximum(best,z.max(0),out=best); np.minimum(low,z.min(0),out=low)
        for q,c in zip(np.where(ok)[0],np.where(ok)[0]): pass
        idx=np.where(ok)[0]; zz=z[:,0]
        for q in np.where(np.abs(zz)>3.0)[0]: rows.append((names[idx[q]],float(zz[q])))
    m=len(cols); take([(c,) for c in range(m)],X)
    for a in range(m):
        Xa=X*X[:,[a]]; take([(a,c) if c>a else (a,a) for c in range(m)],np.where(np.arange(m)>a,Xa,0))
        for b in range(a+1,m):
            keep=Xa[:,b]>0
            if keep.sum()<250: continue
            Z=X[keep][:,b+1:]; 
            if Z.shape[1]==0: continue
            cnt=Z.sum(0); ok=cnt>=250
            if not ok.any(): continue
            Z=Z[:,ok]; v=Z.T@V[keep]; z=(Z.T@R[keep])/np.sqrt(v)[:,None]; np.maximum(best,z.max(0),out=best); np.minimum(low,z.min(0),out=low); ids=np.where(ok)[0]+b+1
            for q in np.where(np.abs(z[:,0])>3.0)[0]: rows.append(((a,b,int(ids[q])),float(z[q,0])))
    print('took',round(time.time()-t0),'s. best real z',round(best[0],2),'luck alone: median best',round(np.median(best[1:]),2),'95th',round(np.quantile(best[1:],.95),2),'| worst real',round(low[0],2),'luck',round(np.median(low[1:]),2),round(np.quantile(low[1:],.05),2))
    for r,z in sorted(rows,key=lambda q:-q[1])[:25]+sorted(rows,key=lambda q:q[1])[:12]:
        M=X[:,list(r)].all(1); f=lambda q:f'{q.sum():5d} said {100*P[q].mean():.1f} got {100*Y[q].mean():.1f} roi {100*ROI[q].mean():+.1f}'; print(round(z,2),' & '.join(cols[c] for c in r),'| all',f(M),'| 1st half',f(M&~H),'| 2nd',f(M&H))
