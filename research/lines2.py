import pandas as pd,numpy as np
D=pd.read_pickle('lines.pkl'); P=pd.read_pickle('p4.pkl')
def ip(x):
    x=pd.to_numeric(x.astype(str).str.replace('EVEN','100').str.replace('+','',regex=False),errors='coerce'); return np.where(x>0,100/(x+100),-x/(-x+100))
for a,b in (('co','po'),('cu','pu'),('oo','oo_'),('ou','ou_')): D[b]=ip(D[a])
A=D.groupby(['season','game_id','player_id','s','close']).agg(open=('open','median'),po=('po','max'),pu=('pu','max'),oo=('oo_','max'),ou=('ou_','max')).reset_index()
A['nv']=A.po/(A.po+A.pu); A['two']=A.nv.notna(); A['d']=(A.nv-.5).abs().fillna(9)
M=A.sort_values('d').drop_duplicates(['game_id','player_id','s']); print('props',len(M), M.groupby('season').two.mean().round(3).to_dict())
S={'PASS':'passing_yards','ATT':'attempts','CMP':'completions','PTD':'passing_tds','INT':'passing_interceptions','RUSH':'rushing_yards','CAR':'carries','RECY':'receiving_yards','REC':'receptions'}
P['rr']=P.rushing_yards+P.receiving_yards; P['pr']=P.passing_yards+P.rushing_yards; S.update({'RR':'rr','PR':'pr'})
L=P[['game_id','player_id','ord','pos','offense_pct']+list(S.values())].melt(['game_id','player_id','ord','pos','offense_pct'],var_name='col',value_name='y'); L['s']=L.col.map({v:k for k,v in S.items()})
M=M.merge(L.drop(columns='col'),on=['game_id','player_id','s'],how='inner'); print('with results',M.groupby(['season']).size().to_dict())
M['hit']=(M.y>M.close).astype(float); 
print(M.groupby(['season','s']).agg(n=('hit','size'),over=('hit','mean'),nv=('nv','mean'),mae_close=('y',lambda v:(v-M.loc[v.index,'close']).abs().mean()),mae_open=('y',lambda v:(v-M.loc[v.index,'open']).abs().mean())).round(3).unstack(0).to_string())
for y in (2024,2025):
    x=M[(M.season==y)&M.nv.notna()]; ll=-(x.hit*np.log(x.nv)+(1-x.hit)*np.log(1-x.nv)).mean(); print(y,'log loss of no-vig',round(ll,4),'n',len(x),'overs',x.hit.mean().round(3),'implied',x.nv.mean().round(3),'vig',(x.po+x.pu).mean().round(3)); b=pd.cut(x.nv,[0,.42,.46,.5,.54,.58,1]); print(x.groupby(b).agg(n=('hit','size'),nv=('nv','mean'),hit=('hit','mean')).round(3).to_string())
M.to_pickle('main.pkl')
