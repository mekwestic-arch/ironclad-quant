import pandas as pd,numpy as np,subprocess,json
from kal2 import K,line,fee,res
from side import R as RP
R=pd.read_pickle('d/RA.pkl'); X=pd.read_pickle('d/XA.pkl'); R['pf']=RP.pf; i=(R.S==2026)&R.m.isin(['PTS','REB','AST','3PM']); R=R[i]; X=X[i]
D=pd.concat([R[['gid','pid','m','line','pf','oline','do','du']],X],axis=1); D['k']=(D.line+.5).astype(int); M=K.drop(columns='pf').merge(D,on=['gid','pid','m','k']); M['sp']=M.ask-M.bid
print('Kalshi markets at DraftKings\' main line',len(M),'games',M.gid.nunique()); t=M[(M.bid>0)&(M.ask<100)&(M.sp<=5)&(M.off>=-60)]; line('Yes, main lines',t); line('No, main lines',t,'no')
mid=(t.bid+t.ask)/200; print('Kalshi mid minus DK fair: avg',round((mid-t.pf).mean()*100,2),'spread of gap',round((mid-t.pf).std()*100,2)); 
y=t.y.astype(float); ll=lambda p:-(y*np.log(p)+(1-y)*np.log(1-p)).mean(); print('log loss Kalshi',round(ll(mid.clip(.02,.98)),5),'DK fair',round(ll(t.pf),5),'half/half',round(ll(((mid+t.pf)/2).clip(.02,.98)),5))
import statsmodels.api as sm
lg=lambda p:np.log(p/(1-p)); Z=sm.Logit(y,sm.add_constant(np.column_stack([lg(mid.clip(.02,.98)),lg(t.pf)]))).fit(disp=0,cov_type='cluster',cov_kwds={'groups':pd.factorize(t.gid)[0]}); print('who is right? weights: Kalshi %.2f +- %.2f, DraftKings %.2f +- %.2f'%(Z.params.iloc[1] if hasattr(Z.params,'iloc') else Z.params[1],Z.bse.iloc[1] if hasattr(Z.bse,'iloc') else Z.bse[1],Z.params.iloc[2] if hasattr(Z.params,'iloc') else Z.params[2],Z.bse.iloc[2] if hasattr(Z.bse,'iloc') else Z.bse[2]))
print('\nBUY YES on Kalshi when its asking price is below DraftKings fair by:'); a=M[(M.bid>0)&(M.ask<100)&(M.off==0)]
for lo,hi in((-99,-5),(-5,-2),(-2,0),(0,2),(2,4),(4,7),(7,50)): line(f'  {lo} to {hi} pts cheap',a[(a.pf*100-a.ask>=lo)&(a.pf*100-a.ask<hi)])
print('BUY NO when its price is below DraftKings fair by:')
for lo,hi in((0,2),(2,4),(4,50)): line(f'  {lo} to {hi} pts cheap',a[((1-a.pf)*100-(100-a.bid)>=lo)&((1-a.pf)*100-(100-a.bid)<hi)],'no')
print('\nSPORTSBOOK UNDER RULES at Kalshi No prices'); line('REB, avg 10%+ below line',t[(t.m=='REB')&(t['avg:10%belowLine']==1)],'no'); line('all four, avg 10%+ below',t[t['avg:10%belowLine']==1],'no'); line('all four, avg below + tough D',t[(t['avg:10%belowLine']==1)&((t['def:toughPos']==1)|(t['def:toughStat']==1))],'no')
print('OVERS at Kalshi Yes prices'); line('avg 12%+ above line',t[t['avg:12%aboveLine']==1]); line('AST, shooting more lately',t[(t.m=='AST')&(t['shot:more']==1)]); line('AST all',t[t.m=='AST']); line('season 60%+ at this line',t[t['form:szn60']==1]); line('away',t[t['site:away']==1]); line('home',t[t['site:home']==1]); line('coming off a big game',t[t['last:big']==1]); line('star just ruled out',t[t['out:freshTop2']==1]); line('soft vs position',t[t['def:softPos']==1])
M.to_pickle('d/M.pkl')
