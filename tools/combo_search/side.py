import pandas as pd,numpy as np,subprocess,run
R=pd.read_pickle('d/RA.pkl'); X=pd.read_pickle('d/XA.pkl'); run.R=R; run.X=X; XV=X.values.astype(bool); lab=run.lab
from scipy.optimize import brentq
# stricter fair price: power method puts more of the book's cut on the longer side
a=(1/R.do).values; b=(1/R.du).values; lo=np.ones(len(R)); hi=np.full(len(R),1.6)
for _ in range(40):
    k=(lo+hi)/2; g=a**k+b**k>1; lo=np.where(g,k,lo); hi=np.where(g,hi,k)
R['pf']=a**lo; print('power fair vs plain: mean shift Over',round((R.pf-R.fair).mean()*100,2)); 
def scan(path,depth,minN,reps=0,top=30,mask=1,side=1,seed=3):
    return subprocess.run(['./scan1',path,str(depth),str(minN),str(reps),str(seed),str(top),str(mask),str(side)],capture_output=True,text=True).stdout.strip().split('\n')
def memb(q):
    m=np.ones(len(R),bool)
    for k in q[:4]:
        if int(k)>=0: m&=XV[:,int(k)]
    return m
def st(m,s,f='pf'):
    p=R[f][m]; e=(R.over[m]-p)*s; n=len(e)
    if n<2: return (0,0,0,0,0)
    c=np.sqrt((e.groupby(R.gid[m]).sum()**2).sum())/n; w=R.over[m] if s>0 else ~R.over[m]; q=p if s>0 else 1-p; d=R.do[m] if s>0 else R.du[m]
    return n,round(w.mean()*100,1),round(e.mean()*100,1),round(c*100,1),round((w*d-1).mean()*100,1)
if __name__=='__main__':
    S=R.S.values; print('baseline power fair: Under edge by season',[st(S==s,-1) for s in(2023,2024,2025,2026)])
    R['e']=R.over-R.pf; run.write('d/p.bin')
    for side in(1,-1):
        print('\n=====',('OVERS','UNDERS')[side<0],'all seasons, strict fair price')
        for depth,minN,reps in((1,500,60),(2,500,60),(3,500,60),(4,500,20)):
            o=scan('d/p.bin',depth,minN,top=8,side=side); mz=np.array(scan('d/p.bin',depth,minN,reps=reps,side=side)[1].split(),float); print(f'depth {depth}',o[0],'luck: median',np.median(mz).round(2),'95th',np.quantile(mz,.95).round(2),flush=True)
            for l in o[1:9]:
                q=l.split(); m=memb(q); print('   z',q[6],st(m,side),[st(m&(S==s),side)[2] for s in(2023,2024,2025,2026)],lab(q))
    print('\n===== DISCOVER on two seasons, CHECK on the other two (strict price)')
    for tr,nm in((np.isin(S,[2023,2024]),'find 2023-24+2024-25 -> check 2025-26+2026-27'),(np.isin(S,[2024,2026]),'find 2024-25+2026-27 -> check 2023-24+2025-26'),(S==2023,'find 2023-24 -> check later'),):
        run.write('d/q.bin',split=np.where(tr,1,2))
        for side in(1,-1):
            for depth in(2,3,4):
                L=[l.split() for l in scan('d/q.bin',depth,400,top=100,side=side)[1:]]; r=[]; u=np.zeros(len(R),bool)
                for q in L: m=memb(q); r.append((st(m&tr,side)[2],st(m&~tr,side)[2])); u|=m
                r=np.array(r); print(nm,('Overs ','Unders')[side<0],f'{depth}-fact top 100: found at',r[:,0].mean().round(1),'-> new data',r[:,1].mean().round(1),'positive',(r[:,1]>0).mean().round(2),'| all of them together on new data',st(u&~tr,side),flush=True)
