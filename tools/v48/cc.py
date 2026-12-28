import pandas as pd,numpy as np,json,re
src=open('b.py').read().replace("f'm{y}.csv'","f'cm{y}.csv'").replace("f'x{y}.f32'","f'cx{y}.f32'");exec(src[:src.index("if __name__")])
c=open('c.py').read();exec(c[c.index("from scipy"):c.index("for y in (2025")])
for ty in (2025,2026):
    tr=(D.y<ty).values;te=((D.y==ty)&(D.d>=ty*10000+1101)).values;D[f'q{ty}']=np.mean([num(fit(X,tr,s),X) for s in(0,1)],0);rep(f'{ty} clean trained',D[f'q{ty}'].values,te)
    t=D[te].copy();t['q']=t[f'q{ty}']
    for nm,k,o,uu in(('closing','ck','co','cu'),('opening','ok','oo','ou')):
        s=t.dropna(subset=[k,o,uu]);s=s[(s[o]!=0)&(s[uu]!=0)].copy();s['p']=fair(s[o],s[uu]);s['win']=s.v>s[k];mm=np.maximum(.4,s.l+(s[k]-s.ck.fillna(s[k])));s['e']=(s.q-mm)/np.sqrt(mm);s=s[(s.p>.25)&(s.p<.75)]
        print(nm,len(s),'weight z %.2f'%z(s.e*(s.win-s.p),s.gid),end=' ')
        for q in(.05,.1,.2):
            x=s[s.e>=s.e.quantile(1-q)];f=np.where(x[o]>0,x[o]/100,100/-x[o].clip(upper=-1));print(f'| over top {int(q*100)}% n {len(x)} hit {x.win.mean():.3f} fair {x.p.mean():.3f} z {z(x.win-x.p,x.gid):.2f} roi at DK {np.where(x.win,f,-1).mean():+.3f} his kinds {x[x.his==1].win.mean():.3f}/{x[x.his==1].p.mean():.3f} n{(x.his==1).sum()}',end=' ')
        print()
D.to_pickle('DC.pkl')
