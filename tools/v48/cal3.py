src=open('cal2.py').read();i=src.index("K['b']=pd.cut");exec(src[:i])
from scipy.optimize import minimize
L=lambda p:np.log(p/(1-p));S=lambda x:1/(1+np.exp(-x));K['lp']=L(K.m);K['w']=np.minimum(K.sp,20)/10;K['i3']=(K.s=='3PM')*1.
sets={'scale only':lambda t:np.c_[t.lp,np.ones(len(t))],'scale+spread':lambda t:np.c_[t.lp,np.ones(len(t)),t.w,t.w*t.lp],'+stat':lambda t:np.c_[t.lp,np.ones(len(t)),t.w,t.w*t.lp,t.s=='3PM',t.s=='AST',t.s=='REB']}
days=sorted(K.d.unique());ll=lambda y,p:-np.where(y,np.log(p),np.log(1-p))
for name,fx in sets.items():
    A=fx(K).astype(float);w0=np.r_[1,np.zeros(A.shape[1]-1)];out=[];big=[];w=w0
    for i in range(14,len(days)):
        if (i-14)%7==0:
            tr=(K.d<days[i]).values;y=K.y.values[tr].astype(float);a=A[tr]
            f=lambda w:(np.mean(np.logaddexp(0,a@w)-y*(a@w))+30/len(y)*((w-w0)**2).sum(),a.T@(S(a@w)-y)/len(y)+60/len(y)*(w-w0))
            w=minimize(f,w,jac=True).x
        te=(K.d==days[i]).values;q=S(A[te]@w);t=K[te];g=ll(t.y,t.m)-ll(t.y,q);out.append((g.sum(),len(t)));big.append(pd.DataFrame(dict(d=t.d,g=t.g,s=t.s,m=t.m,q=q,y=t.y,sp=t.sp,ask=t.ask,gain=g)))
    b=pd.concat(big);gg=b.groupby('g').gain.sum();print(f"{name:13s} gain/1000 {1000*b.gain.mean():.3f} z {gg.sum()/np.sqrt((gg**2).sum()):.2f} nights {sum(o[0]>0 for o in out)}/{len(out)} w",w.round(3))
    for lo,hi in((.02,.2),(.2,.5),(.5,.65),(.65,.8),(.8,.97)):
        t=b[(b.m>lo)&(b.m<=hi)];print(f'   {lo}-{hi} n {len(t)} price {t.m.mean():.3f} fixed {t.q.mean():.3f} hit {t.y.mean():.3f}',end=';')
    print(); print('   wide>6:',*(f"{lo}: price {t.m.mean():.3f} fixed {t.q.mean():.3f} hit {t.y.mean():.3f} n{len(t)};" for lo,hi in((.02,.35),(.35,.65),(.65,.97)) for t in [b[(b.sp>6)&(b.m>lo)&(b.m<=hi)]]))
    b['e']=b.q-b.ask/100;t=b[(b.e>.01)];print('   bets where fixed chance is 1+ over the asking price:',len(t),'hit %.3f ask %.3f roi %.3f z %.2f'%(t.y.mean(),t.ask.mean()/100,(t.y/(t.ask/100)-1).mean(),(t.y-t.ask/100).groupby(t.g).sum().pipe(lambda x:x.sum()/np.sqrt((x**2).sum()))))
