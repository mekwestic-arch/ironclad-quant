from final_w import *
import fit
P=fit.P
Y=(2020,2025)
print('touchdowns'); 
for ps in (['WR'],['TE'],['WR','TE'],['RB']):
    fit.run('TD',ps,.12,['pos_TD','pos_PTD','pos_RECY','d_epa','limp','vt','dome'],seas=Y); fit.run('TD',ps,.12,['pos_TD','pos_PTD','d_ypd','limp','vt'],seas=Y)
fit.run('TD',['RB'],.12,['pos_TD','d_repa','d_rsuc','limp','vc','bc','fav7'],seas=Y); fit.run('TD',['RB'],.12,['pos_TD','d_repa','limp','vc'],seas=Y)
print('interceptions'); fit.run('INT',['QB'],.3,['pos_INT','d_epa','fav7','tot','windy','vt'],seas=Y); fit.run('INT',['QB'],.3,['pos_INT','fav7'],seas=Y)
print('QB runs, carries'); fit.run('RUSH',['QB'],8,['pos_RUSH_all','d_rsuc','fav7'],seas=Y); fit.run('CAR',['QB'],2.5,['pos_RUSH_all','d_rsuc','fav7'],seas=Y)
print('PTD'); fit.run('PTD',['QB'],.7,['d_epa','limp','vt','windy'],seas=Y)
# longest catch and run
import numpy as np
B=pd.read_pickle('pbp.pkl'); lr=B[B.receiver_player_id.notna()].groupby(['game_id','receiver_player_id']).receiving_yards.max(); lr.index.names=['game_id','player_id']; lu=B[B.rusher_player_id.notna()].groupby(['game_id','rusher_player_id']).rushing_yards.max(); lu.index.names=['game_id','player_id']
P=P.merge(lr.rename('lrec').reset_index(),on=['game_id','player_id'],how='left').merge(lu.rename('lrsh').reset_index(),on=['game_id','player_id'],how='left').fillna({'lrec':0,'lrsh':0}); P=P.sort_values(['player_id','ord']).reset_index(drop=True)
import usual as U; U.new=np.r_[True,P.player_id.values[1:]!=P.player_id.values[:-1]]; U.sea=P.season.values; S['LREC']='lrec'; S['LRSH']='lrsh'
for s in ('LREC','LRSH'): P['u_'+s],P['n_'+s]=U.usual(P[S[s]].values.astype(float),12,.5)
fit.P=P; fit.run('LREC',['WR','TE'],10,['pos_RECY','d_ypd','zone_x','vt','qbq','dome','windy'],seas=Y); fit.run('LRSH',['RB'],7,['pos_RUSH_all','d_ypc','d_rsuc','vc','bc'],seas=Y)
# constants the site needs
exec(open('deep.py').read().split('# ---------- defense efficiency')[0].replace("P=pd.read_pickle('p2.pkl');","P=pd.read_pickle('p2.pkl');"))
print('lgz',lgz.round(4).tolist()); print('exp',[round(x,3) for x in exp]); print({q:[round(x,4) for x in v] for q,v in posz.items()})
