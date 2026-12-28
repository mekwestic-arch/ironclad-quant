src=open('cc.py').read()
import pandas as pd,numpy as np
D=pd.read_pickle('DC.pkl');c=open('c.py').read();exec(c[c.index("from scipy"):c.index("for y in (2025")])
for y in(2025,2026):
    s=D[(D.y==y)&(D.d>=y*10000+1101)].dropna(subset=['ok','oo','ou']);s=s[(s.oo!=0)&(s.ou!=0)].copy();s['p']=fair(s.oo,s.ou);s['win']=s.v>s.ok;mm=np.maximum(.4,s.l+(s.ok-s.ck));s['e']=(s[f'q{y}']-mm)/np.sqrt(mm);s=s[(s.p>.25)&(s.p<.75)]
    print(y,'quantiles',s.e.quantile([.8,.9,.95]).round(3).tolist())
    for th in(.2,.3,.4,.5):
        for nm,x in(('all',s[s.e>th]),('his',s[(s.e>th)&(s.his==1)]),('his, one per player',s[(s.e>th)&(s.his==1)].sort_values('e',ascending=False).drop_duplicates(['gid','pid']))):
            print(f'  >{th} {nm}: n {len(x)} hit {x.win.mean():.3f} fair {x.p.mean():.3f} z {z(x.win-x.p,x.gid):.2f} closed higher {(x.ck>x.ok).mean():.2f} lower {(x.ck<x.ok).mean():.2f}',end=' |')
        print()
e=pd.read_pickle('/home/claude/min/edge.pkl');import json;b=json.load(open('root/data/train/minutes_before.json'));k=list(b)[5];g=list(b[k])[0];p=list(b[k][g])[0];print(k,g,p,b[k][g][p],e[(e.gid.astype(str)==g)&(e.pid.astype(str)==p)][['mn','u']].head(1).values)
