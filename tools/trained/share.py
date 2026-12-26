import sys,numpy as np,pandas as pd
Q=pd.read_pickle('/home/claude/llm/Q26b.pkl')[['D','gid','pid','m','y','mc','line','fair','site_u','site','site2','mix','op']]; 
for f in sys.argv[1:]:
    s=pd.read_csv(f,dtype={'D':str,'gid':str,'pid':str}); s['new']=(s.u*(1+s.lift.fillna(0)+s.out)).clip(lower=.1); s['onlyout']=s.u*(1+s.out); x=Q.merge(s[['D','gid','pid','m','new','onlyout','out']],on=['D','gid','pid','m']); w=1/x.mc
    def tab(z,t):
        w=1/z.mc; U=((z.y-z.site_u)**2*w).mean(); L=((z.y-z.mc)**2*w).mean(); sh=lambda k:100*(U-((z.y-z[k])**2*w).mean())/(U-L); g=(((z.y-z.site2)**2-(z.y-z.new)**2)*w).groupby(z.D).sum(); h=(((z.y-z.new)**2-(z.y-z['mix'])**2)*w).groupby(z.D).sum(); print(f"  {t:6s} n={len(z):6d}: old formula {sh('site2'):5.1f}%  new {sh('new'):5.1f}% (absences alone {sh('onlyout'):.1f}%)  trained {sh('mix'):5.1f}% | new beats old t {g.sum()/np.sqrt((g**2).sum()):.1f} ({(g>0).sum()} of {len(g)} nights), trained beats new t {h.sum()/np.sqrt((h**2).sum()):.1f} ({(h>0).sum()} nights) | totals: new {z.new.sum()/z.y.sum():.3f} old {z.site2.sum()/z.y.sum():.3f} line {z.mc.sum()/z.y.sum():.3f}")
    print(f); tab(x,'all'); [tab(x[x.m==m],m) for m in ('PTS','REB','AST','3PM','P+A','P+R')]; b=pd.cut(x.op,[-1,8,15,25,40,200]); g=x.groupby(b)[['site_u','y','mc','site2','new','mix']].sum(); print((100*(g.div(g.site_u,axis=0)-1)).round(1).to_string())
