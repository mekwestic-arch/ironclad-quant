import pandas as pd,numpy as np,run
from run import scan,names
import run as r0
RS=[];XS=[]
for t in ('2023','2024','2025',''):
    R=pd.read_pickle(f'd/R{t}.pkl'); X=pd.read_pickle(f'd/X{t}.pkl'); R['S']=int(t or 2026)
    if t=='2024':
        bad=(R.line-R.oline).abs()>=4
        for c in X.columns:
            if c.startswith('move:'): X.loc[bad,c]=0
    RS.append(R);XS.append(X)
R=pd.concat(RS,ignore_index=True); X=pd.concat(XS,ignore_index=True); R['e']=R.over-R.fair; run.R=R; run.X=X
R.to_pickle('d/RA.pkl'); X.to_pickle('d/XA.pkl'); XV=X.values.astype(bool)
def memb(q):
    m=np.ones(len(R),bool)
    for k in q[:4]:
        if int(k)>=0: m&=XV[:,int(k)]
    return m
def st(m,s=1):
    e=(R.e[m]*s); n=len(e)
    if n<2: return (0,0,0,0)
    c=np.sqrt((e.groupby(R.gid[m]).sum()**2).sum())/n; w=R.over[m] if s>0 else ~R.over[m]; f=R.fair[m] if s>0 else 1-R.fair[m]
    return n,round(e.mean()*100,1),round(c*100,1),round((w/f-1).mean()*100,1)
lab=run.lab
if __name__=='__main__':
    s26=(R.S==2026).values; old=~s26
    print('A) this season\'s best combos, checked in 2023-2025 seasons'); run.write('d/s26.bin',split=np.where(s26,1,2))
    for side in(1,-1):
        o,_=scan('d/s26.bin',4,150,top=4000,mask=1); L=[l.split() for l in o[1:]]; L=[q for q in L if np.sign(float(q[6]))==side][:200]; r=[]
        for i,q in enumerate(L):
            m=memb(q); a=st(m&s26,side); b=st(m&old,side); r.append((a[1],b[1],b[0],b[1]/max(b[2],.1)))
            if i<8: print('Over ' if side>0 else 'Under',a,'->',b,lab(q))
        r=np.array(r); print('  top 200',('Overs','Unders')[side<0],': this season avg',r[:,0].mean().round(1),' earlier seasons avg',np.average(r[:,1],weights=r[:,2]).round(2),' share positive',(r[:,1]>0).mean().round(2),' baseline',st(old,side)[1])
    run.write('d/big.bin')
    for depth,minN,reps in((1,500,200),(2,500,200),(3,500,100),(4,800,30)):
        o,t=scan('d/big.bin',depth,minN,top=6000); L=[l.split() for l in o[1:]]; n,t2=scan('d/big.bin',depth,minN,reps=min(60,reps)); mz=np.array(n[1].split(),float)
        print(f'\nB) ALL SEASONS depth {depth}',o[0],'luck alone median',np.median(mz).round(2),'95th',np.quantile(mz,.95).round(2),round(t+t2),'s',flush=True)
        for side in(1,-1):
            print(' best',('Overs','Unders')[side<0])
            for q in [q for q in L if np.sign(float(q[6]))==side][:12]:
                m=memb(q); print(f"  z{abs(float(q[6])):5.2f}",st(m,side),'by season',[st(m&(R.S==s).values,side)[1] for s in(2023,2024,2025,2026)],lab(q))
