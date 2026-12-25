import pandas as pd,numpy as np
fs={2023:'/tmp/feat2023.csv',2024:'/tmp/feat2024.csv',2025:'/tmp/feat2025.csv',2026:'/tmp/feat.csv'}
A=[]
for y,f in fs.items():
    d=pd.read_csv(f); d['season']=y; days=np.sort(d.D.unique()); A.append(d[d.D>=days[8]])
d=pd.concat(A,ignore_index=True)
def ols(X,y,g,ic=True):
    if ic: X=np.column_stack([np.ones(len(X)),X])
    M=X.T@X; b=np.linalg.solve(M,X.T@y); e=y-X@b; u,inv=np.unique(g,return_inverse=True); m=np.zeros((len(u),X.shape[1])); np.add.at(m,inv,X*e[:,None]); V=np.linalg.inv(M)@(m.T@m)@np.linalg.inv(M); return b,b/np.sqrt(np.diag(V))
MINU={'PTS':8,'REB':3,'AST':2,'3PM':1}; OUT={'PTS':('op',20),'REB':('orb',8),'AST':('oa',5),'3PM':('op',20)}
am=lambda x:np.where(x>0,1+x/100,1+100/np.abs(x))
for s in ['PTS','REB','AST','3PM']:
    q=d[(d.s==s)&(d.u>=MINU[s])].copy(); q['su']=np.sqrt(q.u); q['z']=(q.y-q.u)/q.su; o,sc=OUT[s]; q['o']=q[o]/sc
    F=['pos','def','opace','o']; old=q[q.season<2026]; new=q[q.season==2026].copy()
    b,t=ols(np.column_stack([old[f]*old.su for f in F]),old.z.values,old.gid.values); print('\n',s,'old fit',' '.join(f'{f}={x:.3f}({y:.1f})' for f,x,y in zip(F,b[1:],t[1:])))
    ba,ta=ols(np.column_stack([q[f]*q.su for f in F]),q.z.values,q.gid.values); print('   all seasons',' '.join(f'{f}={x:.3f}({y:.1f})' for f,x,y in zip(F,ba[1:],ta[1:])),'intercept',ba[0].round(3))
    for lab,cols in [('matchup only',F[:3]),('with outs',F)]:
        new['b']=sum(new[f]*b[1+F.index(f)] for f in cols); bb,tt=ols((new.b*new.su).values[:,None],new.z.values,new.gid.values); print(f'   this season, {lab}: slope {bb[1]:.2f} t={tt[1]:.1f}',end=' ')
        k=new.sort_values('b'); n=len(k)//10; print('| bottom/top 10% boost',(k.b.head(n)*k.u.head(n)).mean().round(2),(k.b.tail(n)*k.u.tail(n)).mean().round(2),'actual minus usual',(k.y-k.u).head(n).mean().round(2),(k.y-k.u).tail(n).mean().round(2),'all',(k.y-k.u).mean().round(2))
        w=new[new.line.notna()&new.over.notna()&new.under.notna()&(new.y!=new.line)].copy(); po=1/am(w.over); pu=1/am(w.under); w['f']=po/(po+pu); w['h']=(w.y>w.line)*1.; w=w.sort_values('b'); n=len(w)//5
        print('      vs DK close, by fifth of boost: '+' '.join(f'{(w.h-w.f).iloc[i*n:(i+1)*n].mean()*100:+.1f}' for i in range(5)),'(points over fair)')
    if s!='3PM':
        k=new.dropna(subset=['sty']); X=np.column_stack([k.b*k.su,k.sty]); bb,tt=ols(X,k.z.values,k.gid.values); print(f'   adding style: boost {bb[1]:.2f}({tt[1]:.1f}) style {bb[2]:.2f}({tt[2]:.1f})',end=' ')
        for p in 'GFC': kk=k[k.p==p]; bb,tt=ols(np.column_stack([kk.b*kk.su,kk.sty]),kk.z.values,kk.gid.values); print(f'{p}: {bb[2]:.2f}({tt[2]:.1f})',end=' ')
        kk=k.dropna(subset=['zm']); bb,tt=ols(np.column_stack([kk.b*kk.su,kk.sty,kk.zm*kk.su]),kk.z.values,kk.gid.values); print(f'| zone mix {bb[3]:.2f}({tt[3]:.1f})')
print('\n=== against the closing price, every season (weights fit on all seasons together; the price test does not use the fit)')
W={'PTS':(.15,.74,.78,.112),'REB':(.47,.21,.43,.101),'AST':(.66,.65,.25,.125),'3PM':(.5,.58,0,.104)}
allw=[]
for s in ['PTS','REB','AST','3PM']:
    q=d[(d.s==s)&(d.u>=MINU[s])&d.line.notna()&d.over.notna()&d.under.notna()].copy(); q=q[(q.y!=q.line)&(q.over.abs()>=100)&(q.under.abs()>=100)]; o,sc=OUT[s]
    a=W[s]; q['mb']=a[0]*q.pos+a[1]*q['def']+a[2]*q.opace; q['ob']=a[3]*q[o]/sc; q['b']=q.mb+q.ob; po=1/am(q.over); pu=1/am(q.under); q=q[(po+pu>1)&(po+pu<1.2)]; po=1/am(q.over); pu=1/am(q.under); q['f']=po/(po+pu); q['h']=(q.y>q.line)*1.; q['e']=q.h-q.f; q['roi']=np.where(q.h==1,am(q.over)-1,-1); allw.append(q)
q=pd.concat(allw)
for col in ['b','mb','ob']:
    print(col)
    for s in ['PTS','REB','AST','3PM','ALL']:
        k=q if s=='ALL' else q[q.s==s]
        r=[]
        for y in [2023,2024,2025,2026]:
            kk=k[k.season==y]; 
            if len(kk)<500: r.append(f'{y}: n/a'); continue
            c=kk[col].quantile(.8); t=kk[kk[col]>=c]; g=t.groupby('gid').e.agg(['sum','count']); se=np.sqrt((g['sum']**2).sum())/len(t); r.append(f'{y}: top5th {t.e.mean()*100:+.1f}±{se*100:.1f} (n={len(t)}, roi {t.roi.mean()*100:+.1f}%)')
        print('  ',s,' | '.join(r))
