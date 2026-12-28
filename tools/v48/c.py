import pandas as pd,numpy as np
from scipy.optimize import minimize
D=pd.read_pickle('D.pkl');L=lambda p:np.log(p/(1-p));S=lambda x:1/(1+np.exp(-x))
z=lambda x,g:(lambda t:t.sum()/np.sqrt((t**2).sum()))(pd.Series(np.asarray(x)).groupby(np.asarray(g)).sum())
def fair(o,u):
    f=lambda a:np.where(a>0,100/(a+100),-a/(100-a));a,b=f(o),f(u);return S(L(np.clip(a/(a+b),.02,.98))-.045)
for y in (2025,2026):
    t=D[(D.y==y)&(D.d>=y*10000+1101)].copy();t['q']=t[f'q{y}'];t['e']=(t.q-t.l)/np.sqrt(t.l)
    print('==',y,len(t))
    for nm,k,o,u in(('closing','ck','co','cu'),('opening','ok','oo','ou')):
        s=t.dropna(subset=[k,o,u]);s=s[(s[o]!=0)&(s[u]!=0)].copy();s['p']=fair(s[o],s[u]);s['win']=s.v>s[k];mm=s.l+(s[k]-s.ck.fillna(s[k]));s['e']=(s.q-mm)/np.sqrt(np.maximum(.3,mm)) ;s=s[(s.p>.25)&(s.p<.75)]
        f=lambda w:np.mean(np.logaddexp(0,L(s.p)+w[0]*s.e+w[1])-s.win*(L(s.p)+w[0]*s.e+w[1]));w=minimize(f,[0,0]).x
        print(nm,'weight on trained %.3f'%w[0],'z %.2f'%z(s.e*(s.win-s.p),s.gid))
        for q in(.05,.1,.2):
            for side in('over','under'):
                c=s[s.e>=s.e.quantile(1-q)] if side=='over' else s[s.e<=s.e.quantile(q)];h=c.win if side=='over' else ~c.win;p=c.p if side=='over' else 1-c.p
                print(f'  {side} top {int(q*100)}% n {len(c)} hit {h.mean():.3f} fair {p.mean():.3f} diff {h.mean()-p.mean():+.3f} z {z(h-p,c.gid):.2f}',end=' |')
            print()
# on the lists he bets: his kinds, soft matchups
t=D[(D.y==2026)&(D.d>=20261101)].copy();t['e']=(t.q2026-t.l)/np.sqrt(t.l);t['win']=t.v>=t.k
for nm,c in(('his kinds soft 20+',t[(t.his==1)&(t['rank']>=20)]),('his kinds',t[t.his==1]),('all',t)):
    for a,b in((-9,-.15),(-.15,0),(0,.15),(.15,.3),(.3,9)):
        x=c[(c.e>a)&(c.e<=b)];print(nm,a,b,len(x),'hit %.3f price %.3f z %.2f'%(x.win.mean(),x.p.mean(),z(x.win-x.p,x.gid)),end=' | ')
    print()
K=pd.read_pickle('/home/claude/combo/d/K.pkl');K['gid']=K.gid.astype(int);K['pid']=K.pid.astype(int)
m=t[['gid','pid','s','q2026','l','u']].merge(K,left_on=['gid','pid','s'],right_on=['gid','pid','m']);print('kalshi',len(m),K.k.min())
SPR={'PTS':2.6,'REB':1.6,'AST':1.6,'3PM':1.2}
from math import erf
m['sd']=np.sqrt(m.l*m.s.map(SPR));m['pt']=S(1.6*(m.q2026-(m.k-.5))/m.sd*1.05)
for nm,b,a in(('tip','bid','ask'),('3h','b3','a3'),('6h','b6','a6')):
    x=m[(m[b].notna())&(m[a]-m[b]<=6)&(m[a]-m[b]>0)].copy();x['p']=(x[a]+x[b])/200;x=x[(x.p>.08)&(x.p<.92)];x['e']=(x.q2026-x.l)/np.sqrt(x.l);x['w']=x.y.astype(float)
    print(nm,len(x),'z of trained vs price %.2f'%z(x.e*(x.w-x.p),x.gid));
    for q in(.05,.1,.2):
        c=x[x.e>=x.e.quantile(1-q)];cost=c[a]/100;print(f'   top {q} overs n {len(c)} hit {c.w.mean():.3f} mid {c.p.mean():.3f} z {z(c.w-c.p,c.gid):.2f} ask {cost.mean():.3f} roi at ask {(c.w/cost-1).mean():+.3f}',end='')
    print()
