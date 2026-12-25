# Does "big favorite against a weak server" hold up, by degree, by group, and in the years before Kalshi (Pinnacle's close)?
import numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
x=pd.read_pickle('x.pkl').set_index('i',drop=False); x=x[~x.index.duplicated()]; k=pd.read_pickle('k.pkl'); k=k[~k.index.duplicated()]; x['bid']=k.bid; x['ask']=k.ask; x['km']=(k.bid+k.ask)/200
q=x[(x.wo==0)&(x.dt>='2021-06-01')&(x.pc.notna()|(x.km.between(.02,.98)&((x.ask-x.bid)<=6)))]
def sides(q,p):
    c=['sex','lv','sf','dt','rd','bo','ev']; A=q[c].assign(p=p,y=q.y,Sb=q.Sb,Rb=q.Rb,Sa=q.Sa,Ra=q.Ra,rb=q.r2,ra=q.r1,nb=q.nb_,ask=q.ask/100,ze=q.ze,zs=q.zs3); B=q[c].assign(p=1-p,y=1-q.y,Sb=q.Sa,Rb=q.Ra,Sa=q.Sb,Ra=q.Rb,rb=q.r1,ra=q.r2,nb=q.na_,ask=1-q.bid/100,ze=-q.ze,zs=-q.zs3); s=pd.concat([A,B]); s['fee']=.07*s.ask*(1-s.ask); s['roi']=(s.y-s.ask-s.fee)/(s.ask+s.fee); g=s.groupby(['sex','lv']); s['qs']=g.Sb.rank(pct=True); s['qr']=g.Rb.rank(pct=True); s['qt']=(s.Sb+s.Rb).groupby([s.sex,s.lv]).rank(pct=True); return s
KA=sides(q[q.km.between(.02,.98)&((q.ask-q.bid)<=6)],q[q.km.between(.02,.98)&((q.ask-q.bid)<=6)].km); pi=q[q.pc.between(.02,.98)]; PI=sides(pi,pi.pc)
def r(m,s=KA): z=s[m]; return f'n={len(z):5d} said {100*z.p.mean():.1f} got {100*z.y.mean():.1f} ({100*(z.y.mean()-z.p.mean()):+.1f}±{100*np.sqrt((z.p*(1-z.p)).sum())/max(1,len(z)):.1f})'+(f' roi {100*z.roi.mean():+.1f}' if z.ask.notna().mean()>.9 else '')
if __name__=='__main__':
    for nm,s in (('KALSHI',KA),('PINNACLE to May 2025',PI[PI.dt<'2025-06-01']),('PINNACLE since',PI[PI.dt>='2025-06-01'])):
        print(nm); 
        for lo,hi in ((.6,.7),(.7,.8),(.8,.9),(.9,.98)): 
            b=s.p.between(lo,hi)
            print(f'  {lo}-{hi} by opponent serve quarter:',' | '.join(r(b&(s.qs>a)&(s.qs<=a+.25),s) for a in (0,.25,.5,.75)))
        b=s.p>.8; print('  80+ total rating quarter:',' | '.join(r(b&(s.qt>a)&(s.qt<=a+.25),s) for a in (0,.25,.5))); print('  80+ return quarter:',' | '.join(r(b&(s.qr>a)&(s.qr<=a+.25),s) for a in (0,.25,.5)))
        for sx in 'mw':
            for l in (0,1,2,3,4):
                m=b&(s.qs<=.25)&(s.sex==sx)&(s.lv==l)
                if m.sum()>100: print('   ',sx,l,r(m,s),'| other opponents',r(b&(s.qs>.25)&(s.sex==sx)&(s.lv==l),s))
