"""For every defense: is it softer than usual on one kind of receiver? Slope of (got - usual) on a trait, shrunk, earlier games only."""
import sys; sys.path.insert(0,'/home/claude/nfl/study')
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
import fit; from fit import run, S
P=pd.read_pickle('/home/claude/nfl/role/r1.pkl'); P['dome']=P.roof.isin(['dome','closed']).astype(float); P['windy']=np.clip(P.wind.fillna(0)-10,0,15)/10*(1-P.dome); P['tot']=(P.total-44)/7; P['fav7']=P.fav/7
F=pd.read_pickle('/home/claude/nfl/role/F3.pkl'); size=F.drop_duplicates('pid',keep='last').set_index('pid')
P['ht']=P.player_id.map(size.height).fillna(72.5); P['wtx']=P.player_id.map(size.weight).fillna(202)
P['side']=(P.lside-.5)*np.minimum(1,P.ntg/20)
P['vol']=P.u_TGT
tr={'slot':'slot','depth':'adot','side':'side','height':'ht','weight':'wtx','volume':'vol'}
W=(P.pos=='WR')&P.u_RECY.notna()
for n,c in tr.items(): mu,sd=P.loc[W&(P.u_TGT>=3),c].mean(),P.loc[W&(P.u_TGT>=3),c].std(); P['z_'+n]=((P[c]-mu)/sd).clip(-2.5,2.5).fillna(0)
def slopes(stat,zs,k,pos=('WR',),half=8,carry=.35,joint=False):
    """per defense ridge regression of (y-u)/lg on u*z, with prior k (in units of u*z^2)"""
    m=P.pos.isin(pos)&P['u_'+stat].notna(); d=P[m]; lg=d[S[stat]].sum()/d['u_'+stat].sum(); u=d['u_'+stat].values*lg; r=d[S[stat]].clip(lower=0).values-u; out={z:{} for z in zs}; t=pd.DataFrame({'t':d.opponent_team,'o':d.ord,'s':d.season}); 
    for z in zs: t['n'+z]=r*d['z_'+z].values; t['d'+z]=u*d['z_'+z].values**2; 
    t['r']=r; t['u']=u
    for z in zs: t['uz'+z]=u*d['z_'+z].values
    t=t.groupby(['t','o','s']).sum().reset_index().sort_values(['t','o']); dec=.5**(1/half)
    for z in zs:
        for tm,x in t.groupby('t'):
            a=b=0.0; R=U=UZ=0.0; ps=None
            for o,s,nn,dd,rr,uu,uz in zip(x.o,x.s,x['n'+z],x['d'+z],x.r,x.u,x['uz'+z]):
                if ps is not None and s!=ps: a*=carry; b*=carry; R*=carry; U*=carry; UZ*=carry
                lev=R/(U+400*(1 if stat=='RECY' else .085))                                                   # overall softness, so the slope isn't about that
                out[z][(tm,o)]=(a-lev*UZ)/(b+k); a=a*dec+nn; b=b*dec+dd; R=R*dec+rr; U=U*dec+uu; UZ=UZ*dec+uz; ps=s
    return out
if __name__=='__main__':
    for stat,lo,base,ks in (('RECY',15,['pos_RECY','d_ypd','zone_x'],(300,900,2700)),('REC',1.8,['pos_REC','d_suc','zone_x'],(26,80,240))):
        for k in ks:
            o=slopes(stat,list(tr),k); 
            for z in tr: P['x_'+z]=[o[z].get((t,q),0.0) for t,q in zip(P.opponent_team,P.ord)]*P['z_'+z]
            fit.P=P; print('prior',k); 
            for seas in ((2020,2025),(2020,2026)): run(stat,['WR'],lo,base+['x_'+z for z in tr]+['vt','bt','qbq','fav7','tot','dome','windy'],seas=seas)
            print('   spread',{z:P.loc[W&(P['u_'+stat]>lo),'x_'+z].std().round(4) for z in tr})
