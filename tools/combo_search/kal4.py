import pandas as pd,numpy as np,subprocess,gzip,json,run
from kal2 import K,fee,line,res
from side import scan
RA=pd.read_pickle('d/RA.pkl'); XA=pd.read_pickle('d/XA.pkl'); i=(RA.S==2026)&RA.m.isin(['PTS','REB','AST','3PM']); D=pd.concat([RA.loc[i,['gid','pid','m','line']],XA[i]],axis=1)
cols=[c for c in XA.columns if not c.startswith('price:')]
def build(sfx=''):
    b,a='bid','ask'
    if sfx: b,a='b'+sfx,'a'+sfx
    M=K.drop(columns='pf').merge(D,on=['gid','pid','m']); M=M[(M[b]>0)&(M[a]<100)&((M[a]-M[b])<=5)&(M.off>=-60)].reset_index(drop=True); mid=(M[a]+M[b])/2
    for lo,hi in((0,20),(20,35),(35,50),(50,65),(65,80),(80,100)): M[f'kp:{lo}-{hi}c']=((mid>=lo)&(mid<hi)).astype('uint8')
    M['dist:easier']=(M.k<M.line).astype('uint8'); M['dist:harder']=(M.k>M.line+1).astype('uint8'); return M,b,a
def write(path,M,e,sp):
    nm=[c for c in M.columns if ':' in c and c not in('price:favorite','price:underdog')]; g=np.full(len(nm),-1,'int32')
    for j,n in enumerate(nm):
        for q,p in enumerate(('m:','day:','pos:','who:','kp:')):
            if n.startswith(p): g[j]=q
    cl=pd.factorize(M.gid)[0].astype('int32')
    with open(path,'wb') as f: np.array([len(M),len(nm),cl.max()+1],'int32').tofile(f); e.astype('float32').tofile(f); cl.tofile(f); sp.astype('uint8').tofile(f); M[nm].values.T.astype('uint8').tofile(f); g.tofile(f)
    return nm
if __name__=='__main__':
    M,b,a=build(); cy=(M[a]/100+fee(M[a]/100)).values; cn=((100-M[b])/100+fee((100-M[b])/100)).values; y=M.y.values; print('markets',len(M),'games',M.gid.nunique())
    half=M.D<sorted(M.D.unique())[len(M.D.unique())//2]
    for side,nmS,e,cost,win in((1,'YES (Over)',y-cy,cy,y),(-1,'NO (Under)',-((~y)-cn),cn,~y)):
        nm=write('d/k.bin',M,e,np.where(half,1,2)); V=M[nm].values.astype(bool); lab=lambda q:' + '.join(nm[int(k)] for k in q[:4] if int(k)>=0)
        def memb(q):
            m=np.ones(len(M),bool)
            for k in q[:4]:
                if int(k)>=0: m&=V[:,int(k)]
            return m
        r=lambda m:tuple(np.round(res(cost[m],win[m],M.gid[m].values),1)) if m.sum()>20 else (0,0)
        print(f'\n=== buy {nmS} at the asking price, fee included')
        for d,mn,rp in((1,400,60),(2,400,60),(3,400,60),(4,400,20)):
            o=scan('d/k.bin',d,mn,top=6,mask=3,side=side); mz=np.array(scan('d/k.bin',d,mn,reps=rp,mask=3,side=side)[1].split(),float); print(f'{d}-fact',o[0],'luck median',np.median(mz).round(2),'95th',np.quantile(mz,.95).round(2),flush=True)
            for l in o[1:6]: q=l.split(); m=memb(q); print('   z',q[6],'n',m.sum(),'hit',round(win[m].mean()*100,1),'cost',round(cost[m].mean()*100,1),'ROI,se',r(m),'halves',r(m&half.values)[0],r(m&~half.values)[0],lab(q))
        for d in(2,3,4):
            for tr,te,n in((1,2,'1st half->2nd'),(2,1,'2nd half->1st')):
                L=[l.split() for l in scan('d/k.bin',d,200,top=100,mask=tr,side=side)[1:]]; T=(half.values if tr==1 else ~half.values); u=np.zeros(len(M),bool); x=[]
                for q in L: m=memb(q); u|=m; x.append((r(m&T)[0],r(m&~T)[0]))
                x=np.array(x); print(f'   check {d}-fact {n}: found {x[:,0].mean():+.1f}% -> new games {x[:,1].mean():+.1f}%  share positive {(x[:,1]>0).mean():.2f}')
    print('\n=== when to buy the Over (same markets quoted at all three times)'); Q=K[(K.bid>0)&(K.ask<100)&(K.b3>0)&(K.a3<100)&(K.b6>0)&(K.a6<100)&(K.off>=-60)]; Q=Q[((Q.ask-Q.bid)<=6)&((Q.a3-Q.b3)<=6)&((Q.a6-Q.b6)<=6)]
    for s in('yes','no'):
        for w in('6','3',''): line(f'{s} {w or "0"}h before tip',Q,s,w)
        L=Q[((Q.bid+Q.ask)/2>=65)]
