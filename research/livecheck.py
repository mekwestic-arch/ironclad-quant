import pandas as pd,numpy as np,json
B=pd.read_pickle('pbp.pkl'); B=B[(B.season>=2024)&(B.qtr<=5)]; M=pd.read_pickle('main.pkl'); P=pd.read_pickle('p4.pkl')[['game_id','player_id','team','pos']]
def cum(ids,val): x=B.dropna(subset=[ids]).copy(); x['v']=val(x); return x.pivot_table(index=['game_id',ids],columns='qtr',values='v',aggfunc='sum',fill_value=0).rename_axis(['game_id','player_id'])
C={'RECY':cum('receiver_player_id',lambda x:x.receiving_yards.fillna(0)),'REC':cum('receiver_player_id',lambda x:(x.complete_pass==1).astype(float)),'RUSH':cum('rusher_player_id',lambda x:x.rushing_yards.fillna(0)),'CAR':cum('rusher_player_id',lambda x:(x.rush_attempt==1).astype(float)),'PASS':cum('passer_player_id',lambda x:x.passing_yards.fillna(0)),'CMP':cum('passer_player_id',lambda x:(x.complete_pass==1).astype(float)),'PTD':cum('passer_player_id',lambda x:(x.pass_touchdown==1).astype(float) if 'pass_touchdown' in x else 0)}
wp=B.dropna(subset=['wp','posteam']).groupby(['game_id','posteam','qtr']).wp.last(); out=[]
for s,c in C.items():
    if s=='PTD' and 'pass_touchdown' not in B: continue
    d=M[M.s==s][['game_id','player_id','close','hit','y'] if 'y' in M else ['game_id','player_id','close','hit']].merge(P,on=['game_id','player_id']).merge(c.reset_index(),on=['game_id','player_id'],how='left').fillna(0)
    for r in d.itertuples(index=False):
        v=r._asdict() if hasattr(r,'_asdict') else {}
        q=[float(getattr(r,f'_{i}',0)) for i in range(len(r)) if hasattr(r,f'_{i}')]
        out.append([s,'QRWT'['QRWT'.index({'QB':'Q','RB':'R','WR':'W','TE':'T'}.get(r.pos,'W'))],r.close,int(r.hit),q[:5],[None if pd.isna(z) else round(float(z),3) for z in (wp.get((r.game_id,r.team,k),np.nan) for k in (1,2,3))]])
json.dump(out,open('/tmp/live.json','w')); print(len(out),out[0],out[-1])
