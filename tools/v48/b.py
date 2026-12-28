import pandas as pd,numpy as np,lightgbm as lgb,json,time
F=json.load(open('facts.json')); D=[];X=[]
for y in (2023,2024,2025,2026):
    m=pd.read_csv(f'm{y}.csv');m['y']=y;D.append(m);X.append(np.fromfile(f'x{y}.f32','<f4').reshape(-1,len(F)))
D=pd.concat(D,ignore_index=True);X=np.vstack(X)
e=pd.read_pickle('/home/claude/min/edge.pkl');e['gid']=e.gid.astype(int);e['pid']=e.pid.astype(int);q=e.drop_duplicates(['gid','pid'])[['gid','pid','mn','u']].rename(columns={'u':'mu'})
D=D.merge(q,on=['gid','pid'],how='left');print('minutes joined',D.groupby('y').mn.apply(lambda s:s.notna().mean()).to_dict())
D['mr']=(D.mn/X[:,F.index('um')]);D['md']=D.mn-D.mu; XM=np.column_stack([X,D.mr,D.md]).astype('f4'); D['base']=X[:,0]; r=np.sqrt(D.base.values)
P=dict(objective='l2',learning_rate=.05,num_leaves=31,min_data_in_leaf=300,lambda_l2=20,feature_fraction=.6,bagging_fraction=.7,bagging_freq=1,max_bin=63,verbose=-1,num_threads=2)
def fit(X,tr,seed=0,w=None,nl=300,ns=120,P=P):
    p={**P,'seed':seed}; out=[]
    for k,n in (('a',nl),('b',ns)): out.append(lgb.train(p,lgb.Dataset(X[tr],D[k].values[tr],weight=None if w is None else w[tr]),n))
    return out
num=lambda M,X:np.maximum(.05,D.base.values+r*(M[0].predict(X,num_threads=2)+M[1].predict(X,num_threads=2))/2)
v,l,u=D.v.values,D.l.values,D.u.values; err=lambda q:(v-q)**2/np.maximum(.3,l)
def rep(name,q,te,ref=None):
    a=err(q)[te];U=err(u)[te].mean();L=err(l)[te].mean();s=f'{name:28s} way {100*(U-a.mean())/(U-L):5.1f}%'
    if ref is not None:
        g=pd.Series(err(ref)[te]-a).groupby(D.d.values[te]).sum();s+=f'  against base z {g.sum()/np.sqrt((g**2).sum()):.2f} nights {int((g>0).sum())}/{len(g)}'
    print(s,flush=True)
if __name__=='__main__':
    t=time.time(); res={}
    for ty in (2025,2026):
        tr=(D.y<ty).values;te=((D.y==ty)&(D.d>=ty*10000+1101)).values;print('TEST',ty,te.sum())
        rep('formula',D.f.values,te); b=num(fit(X,tr),X);rep('trained now',b,te);res[ty]=b
        m=num(fit(XM,tr),XM);rep('+ minutes',m,te,b)
        bag=np.mean([num(fit(X,tr,s),X) for s in (1,2,3)]+[b],0);rep('4 copies averaged',bag,te,b)
        bm=np.mean([num(fit(XM,tr,s),XM) for s in (1,2,3)]+[m],0);rep('minutes + 4 copies',bm,te,b)
        w=np.where(D.y==ty-1,2.,1.);rep('newer seasons count more',num(fit(X,tr,0,w),X),te,b)
        big=num(fit(XM,tr,0,None,600,240,{**P,'learning_rate':.025}),XM);rep('minutes, slower+longer',big,te,b)
        sp=np.zeros(len(D));
        for s in D.s.unique():
            k=(D.s==s).values; M=fit(XM,tr&k,0,None,150,70); sp[k]=num(M,XM)[k]
        rep('minutes + stat specialists',(m+sp)/2,te,b); rep('all together',(bm*4+big*2+sp*3)/9,te,b); D[f'q{ty}']=(bm*4+big*2+sp*3)/9;D[f'b{ty}']=b; print(round(time.time()-t))
    D.to_pickle('D.pkl')
