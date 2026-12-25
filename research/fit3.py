from fit import *
import fit
fit.P=pd.read_pickle('p4.pkl'); P=fit.P; P['dome']=P.roof.isin(['dome','closed']).astype(float); P['windy']=np.clip(P.wind.fillna(0)-10,0,15)/10*(1-P.dome); P['tot']=(P.total-44)/7; P['fav7']=P.fav/7; P['limp']=np.log(np.clip(P.imp,8,40)/22.5)
c=['fav7','tot','dome','windy']
for ps in (['WR'],['TE'],['RB']): run('RECY',ps,15 if ps!=['RB'] else 8,['pos_RECY','d_ypd','zone_x','cbq','cb1','CB_out','S_out','LB_out','DL_out','vt','bt','qbq']+c)
run('RECY',['WR'],50,['pos_RECY','d_ypd','zone_x','cbq','cb1','CB_out','S_out','LB_out','DL_out','vt','bt','qbq']+c)
run('REC',['WR'],1.8,['pos_REC','d_suc','zone_x','cbq','cb1','CB_out','S_out','LB_out','DL_out','vt','bt','qbq']+c)
run('RUSH',['RB'],20,['pos_RUSH_all','d_ypc','d_rsuc','LB_out','DL_out','S_out','CB_out','vc','bc']+c)
run('PASS',['QB'],140,['pos_PASS','d_ypd','d_sack','cbq','CB_out','S_out','LB_out','DL_out','vt','bt']+c)
