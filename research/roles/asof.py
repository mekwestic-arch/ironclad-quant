"""For every receiver before every game: how often he lines up inside, which side he works, how deep, from earlier games only."""
import pandas as pd, numpy as np, warnings, pickle; warnings.filterwarnings('ignore')
from sklearn.linear_model import RidgeCV
P=pd.read_pickle('/home/claude/nfl/study/p4.pkl').sort_values(['player_id','ord']).reset_index(drop=True); T=pd.read_pickle('T.pkl'); T['ord']=T.season*100+T.week
F=pd.read_pickle('F3.pkl')
# ---- the season model: slot share from things that can be rebuilt at any date. Fitted on 2023's real shares.
nk=lambda s: ''.join(c for c in s.lower().replace(' jr.','').replace(' iii','').replace(' ii','') if c.isalpha()); al={'gabrieldavis':'gabedavis','cedwilson':'cedrickwilson','joshpalmer':'joshuapalmer','scottymiller':'scottmiller'}
F['k']=F.full_name.fillna('').map(nk).map(lambda k: al.get(k,k)); L=pd.read_csv('labels_2023.txt',sep='|',header=None,names=['tm','name','snaps','slot']); L['k']=L.name.map(nk); J=L.merge(F[(F.season==2023)&(F.position=='WR')],on='k'); J=J[J.n>=15]; J['y']=J.slot/100
C=['adot','mid','sh','m1','m2','height','weight','r_nb','r_cb','r_sf','r_lb']
mu,sd=J[C].mean(),J[C].std(); m=RidgeCV(alphas=np.logspace(-1,3,30)).fit((J[C]-mu)/sd,J.y,sample_weight=np.sqrt(J.n)); w=pd.Series(m.coef_/sd.values,C); b=float(m.intercept_-(w*mu).sum()); print('slot model',round(b,3),w.round(4).to_dict(),'alpha',m.alpha_)
K=pd.read_csv('labels_2026.txt',sep='|',header=None,names=['name','g','slotpts','ppg']); K['k']=K.name.map(nk); K=K.merge(F[(F.season==2026)&(F.position=='WR')],on='k'); K=K[K.n>=25]; print('2026 corr',np.corrcoef(b+K[C]@w,K.slotpts)[0,1].round(3)); pickle.dump((b,w.to_dict()),open('slot_w.pkl','wb'))
# ---- roll it through time
T['z5']=np.select([T.air_yards<0,T.air_yards<5,T.air_yards<10,T.air_yards<20],[0,1,2,3],4); T['isw']=T.sp.isin(['LCB','RCB','CB'])
g=T.groupby(['receiver_player_id','ord']); A=pd.DataFrame({'n':g.size(),'air':g.air_yards.sum(),'mid':g['loc'].apply(lambda s:(s=='m').sum()),'l':g['loc'].apply(lambda s:(s=='l').sum()),'sh':g.z5.apply(lambda s:s.isin([1,2]).sum()),'nb':g.sp.apply(lambda s:(s=='NB').sum()),'cb':g.isw.sum(),'sf':g.sp.apply(lambda s:(s=='S').sum()),'lb':g.sp.apply(lambda s:(s=='LB').sum())})
q=T[T['loc']=='m'].groupby(['receiver_player_id','ord']); A['m1']=q.z5.apply(lambda s:(s==1).sum()); A['m2']=q.z5.apply(lambda s:(s==2).sum()); A=A.fillna(0); cols=list(A.columns); A={k:v for k,v in zip(A.index,A.values)}
wr=F[F.position=='WR'].groupby('season')[['nb','cb','sf','lb','nd']].sum(); br={s:(wr.loc[s,['nb','cb','sf','lb']]/wr.loc[s,'nd']).values for s in wr.index}
# league-average receiver as a starting point, by position
F['n_']=F.n; pm={q:F[(F.position==q)&(F.n>=20)][['adot','mid','sh','m1','m2']].mean().values for q in('WR','TE','RB')}
size=F.drop_duplicates('pid',keep='last').set_index('pid')[['height','weight']]
S=np.full(len(P),np.nan); LS=np.full(len(P),.5); NT=np.zeros(len(P)); prev=None
for i,(pid,o,pos,s) in enumerate(zip(P.player_id,P.ord,P.pos,P.season)):
    if pos not in pm: continue
    if pid!=prev: v=np.zeros(len(cols)); prev=pid; ps=s
    elif s!=ps: v=v*.5**(s-ps); ps=s
    d=dict(zip(cols,v)); n=d['n']; a=pm[pos]; k=10; x={'adot':(d['air']+k*a[0])/(n+k),'mid':(d['mid']+k*a[1])/(n+k),'sh':(d['sh']+k*a[2])/(n+k),'m1':(d['m1']+k*a[3])/(n+k),'m2':(d['m2']+k*a[4])/(n+k)}
    nd=d['nb']+d['cb']+d['sf']+d['lb']; r=[np.log((d[c]+6*z)/((nd+6)*z)) for c,z in zip(('nb','cb','sf','lb'),br[s])]; x.update(dict(zip(('r_nb','r_cb','r_sf','r_lb'),r)))
    x['height'],x['weight']=(size.loc[pid].values if pid in size.index else (72.5,202)); S[i]=b+sum(w[c]*x[c] for c in C); LS[i]=(d['l']+6*.5)/(d['l']+n-d['mid']-d['l']+6) if n else .5; NT[i]=n
    t=A.get((pid,o)); 
    if t is not None: v=v*.95+t
P['slot']=np.clip(S,.03,.92); P['lside']=LS; P['ntg']=NT; P.to_pickle('r1.pkl'); print(P[P.pos=='WR'].groupby('season').slot.describe().round(3).to_string())
# does the side he works hold up?
x=P[(P.pos=='WR')&(P.ntg>=25)]; 
