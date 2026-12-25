from fit import *
import fit
fit.P=pd.read_pickle('p3.pkl'); P=fit.P; P['dome']=P.roof.isin(['dome','closed']).astype(float); P['windy']=np.clip(P.wind.fillna(0)-10,0,15)/10*(1-P.dome); P['cold']=np.clip(35-P.temp.fillna(60),0,40)/20*(1-P.dome); P['tot']=(P.total-44)/7; P['fav7']=P.fav/7; P['limp']=np.log(np.clip(P.imp,8,40)/22.5)
c=['fav7','tot','dome','windy']
for ps in (['WR'],['TE'],['RB'],['WR','TE']): run('RECY',ps,15 if ps!=['RB'] else 8,['pos_RECY','d_ypd','zone_x','zone_pos','vt','bt','qbq']+c)
for ps in (['WR'],['TE'],['WR','TE'],['RB']): run('REC',ps,1.8,['pos_REC','d_suc','zone_x','vt','bt','qbq']+c)
run('RUSH',['RB'],20,['pos_RUSH_all','d_ypc','d_repa','d_rsuc','vc','bc']+c)
run('RUSH',['RB'],20,['pos_RUSH','d_ypc','d_rsuc','vc','bc']+c)
run('PASS',['QB'],140,['pos_PASS','d_ypd','d_epa','d_sack','vt','bt']+c); run('PTD',['QB'],.7,['d_epa','d_ypd','limp','vt','windy'])
for ps in (['RB'],['WR'],['TE']): run('TD',ps,.12,['pos_TD','d_epa','d_repa','limp','vt' if ps!=['RB'] else 'vc','dome'])
