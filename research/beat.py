import pandas as pd,numpy as np,pickle,sys
K=pd.read_pickle('kal.pkl'); P=pd.read_pickle('p4.pkl'); W=pickle.load(open('w.pkl','rb'))
P['dome']=P.roof.isin(['dome','closed']).astype(float); P['windy']=np.clip(P.wind.fillna(0)-10,0,15)/10*(1-P.dome); P['tot']=(P.total-44)/7; P['fav7']=P.fav/7; P['limp']=np.log(np.clip(P.imp,8,40)/22.5)
q=K[K.mid.notna()&K.res.notna()&K.player_id.notna()&(K.wid<=8)].copy(); q['p']=q.mid/100
b=pd.cut(q.p,[0,.05,.1,.2,.3,.4,.5,.6,.7,.8,.9,.95,1]); t=q.groupby(b).agg(n=('res','size'),said=('p','mean'),hit=('res','mean'),ask=('ask','mean')); t['roi_at_ask']=(t.hit/(t.ask/100)-1); print(t.round(3).to_string())
print(q.groupby('s').apply(lambda x: pd.Series({'n':len(x),'said':x.p.mean(),'hit':x.res.mean(),'logloss':-(x.res*np.log(x.p.clip(.005,.995))+(1-x.res)*np.log(1-x.p.clip(.005,.995))).mean()})).round(4).to_string())
# defense part of the matchup for each player game and stat
rows=[]
for (s,pos),(b0,w,de,cx) in W.items():
    m=P[(P.pos==pos)&(P.season>=2024)]; rows.append(pd.DataFrame({'game_id':m.game_id,'player_id':m.player_id,'s':s,'pos_':pos,'u':m['u_'+s],'D':sum(w[k]*m[k].fillna(0) for k in de),'C':sum(w[k]*m[k].fillna(0) for k in cx),'ord':m.ord}))
F=pd.concat(rows); F.to_pickle('idx.pkl'); q=q.merge(F,on=['game_id','player_id','s'],how='inner'); q['e']=q.res-q.p
def cl(x,v): g=x.groupby('game_id')[v].agg(['sum','size']); m=g['sum'].sum()/g['size'].sum(); return m, np.sqrt(((g['sum']-m*g['size'])**2).sum())/g['size'].sum()
q['r']=q.groupby(['s','pos_']).D.rank(pct=True)
for name,x in (('all strikes 30-70c',q[q.p.between(.3,.7)]),('likely 70-92c',q[q.p.between(.7,.92)]),('long 5-25c',q[q.p.between(.05,.25)])):
    print(name,len(x)); 
    for lo,hi in ((0,.2),(.2,.4),(.4,.6),(.6,.8),(.8,1.001)):
        z=x[(x.r>=lo)&(x.r<hi)]; m,se=cl(z,'e'); print(f'   matchup {lo:.1f}-{hi:.1f} n={len(z)} said {z.p.mean():.3f} hit {z.res.mean():.3f} diff {100*m:+.1f} +/- {100*se:.1f}')
for s in ('RECY','REC','RUSH','CAR','RR','PASS','PTD','TD','CMP','ATT'):
    x=q[(q.s==s)&q.p.between(.25,.75)]; 
    if len(x)<80: continue
    a=x[x.r>=.75]; z=x[x.r<.25]; ma,sa=cl(a,'e'); mz,sz=cl(z,'e'); print(f'{s:4s} soft quarter {100*ma:+.1f} +/- {100*sa:.1f} (n {len(a)})   tough quarter {100*mz:+.1f} +/- {100*sz:.1f} (n {len(z)})')
