import pandas as pd,numpy as np
from side import R,X,st
S=R.S.values; S4=(2023,2024,2025,2026); R['adj']=pd.read_pickle('d/adj.pkl').adj if __import__('os').path.exists('d/adj.pkl') else np.nan
Q=R[['refs','S','gid']].assign(e=R.over-R.pf); Q=Q.assign(ref=Q.refs.str.split('|')).explode('ref'); A=Q[Q.S.isin([2023,2025])].groupby('ref').e.agg(['mean','size']); B=Q[Q.S.isin([2024,2026])].groupby('ref').e.agg(['mean','size']); j=A.join(B,lsuffix='1',rsuffix='2').dropna(); j=j[(j.size1>=800)&(j.size2>=800)]; print('referees n',len(j),'corr',round(np.corrcoef(j.mean1,j.mean2)[0,1],2))
a=X['avg:10%belowLine'].values==1; md=X['avg:medianBelow'].values==1; td=(X['def:toughPos'].values==1)|(X['def:toughStat'].values==1); m=R.m.values
ng={s:R[S==s].D.nunique() for s in S4}
def show(n,k,sd=-1):
    z=st(k,sd); fairroi=((~R.over[k] if sd<0 else R.over[k])/( (1-R.pf[k]) if sd<0 else R.pf[k])-1).mean()*100
    print(f'{n:46}',z,'at fair price',round(fairroi,1),'%','| by season',[(st(k&(S==s),sd)[1],st(k&(S==s),sd)[2]) for s in S4],'| per night now',round((k&(S==2026)).sum()/ng[2026],1))
print('UNDERS (n, hit%, pts over fair, +-, % at book price)')
show('every Under',np.ones(len(R),bool))
for q in('PTS','REB','AST','3PM','STL','BLK','P+R','P+A','R+A','PRA'): show('avg 10%+ below line: '+q,a&(m==q))
show('avg 10%+ below line: all',a); show('avg 10%+ below, tough D vs stat/pos',a&td); show('REB avg 10%+ below, tough D',a&td&(m=='REB')); show('REB/3PM/STL/BLK avg below + tough D',a&td&np.isin(m,['REB','3PM','STL','BLK']))
show('avg 10%+ below, lost to line last game bad',a&(X['last:bad'].values==1)); show('REB, not PG: C/F avg below',a&(m=='REB')&(R.pos!='G').values)
print('OVERS mirror'); up=X['avg:12%aboveLine'].values==1; show('avg 12%+ above line: all',up,1); 
for q in('PTS','REB','AST','P+A','P+R'): show('avg 12%+ above: '+q,up&(m==q),1)
show('AST: shooting more lately',(X['shot:more'].values==1)&(m=='AST'),1)
R['gap']=0
