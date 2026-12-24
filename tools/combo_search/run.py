import pandas as pd,numpy as np,subprocess,sys,time
R=pd.read_pickle('d/R.pkl'); X=pd.read_pickle('d/X.pkl'); names=list(X.columns)
R['e']=R.over-R.fair
def write(path,mask=None,split=None):
    N=len(R); cl=pd.factorize(R.gid)[0].astype('int32'); sp=np.ones(N,'uint8') if split is None else split.astype('uint8')
    ex={}  # exclusive groups
    g=np.full(len(names),-1,'int32')
    for i,n in enumerate(names):
        if n.startswith('m:'): g[i]=1
        elif n.startswith('day:'): g[i]=2
        elif n.startswith('pos:'): g[i]=3
        elif n.startswith('who:'): g[i]=4
    with open(path,'wb') as f:
        np.array([N,len(names),cl.max()+1],'int32').tofile(f); R.e.values.astype('float32').tofile(f); cl.tofile(f); sp.tofile(f); X.values.T.astype('uint8').tofile(f); g.tofile(f)
def scan(path,depth,minN,reps=0,seed=1,top=30,mask=1):
    t=time.time(); o=subprocess.run(['./scan',path,str(depth),str(minN),str(reps),str(seed),str(top),str(mask)],capture_output=True,text=True).stdout.strip().split('\n'); return o,time.time()-t
lab=lambda r:' + '.join(names[int(k)] for k in r[:4] if int(k)>=0)
if __name__=='__main__':
    write('d/all.bin')
    for depth,minN in((1,150),(2,150),(3,150)):
        o,t=scan('d/all.bin',depth,minN); print(f'\nDEPTH {depth}',o[0],round(t,1),'s'); 
        for l in o[1:16]:
            r=l.split(); print(f"{float(r[6]):6.2f}  {float(r[5])*100:+5.1f} pts  n={r[4]:>5}  {lab(r)}")
        o,t=scan('d/all.bin',depth,minN,reps=60); mz=np.array(o[1].split(),float); print('luck alone, biggest |z|: median',np.median(mz).round(2),'95th',np.quantile(mz,.95).round(2),round(t,1),'s',flush=True)
