"""One row per player game, 2019-2026, from nflverse. Also one row per team game and per throw/run for the zone work."""
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
R='/home/claude/nfl/raw/'; Y=range(2019,2027)
FIX={'LA':'LAR','JAC':'JAX','WSH':'WAS','OAK':'LV','SD':'LAC','STL':'LAR'}
fx=lambda s: s.replace(FIX)
g=pd.read_csv(R+'games.csv',low_memory=False); g=g[g.season>=2019].copy()
for c in ('away_team','home_team'): g[c]=fx(g[c])
g['done']=g.home_score.notna()
keep=['player_id','player_display_name','position','position_group','season','week','season_type','game_id','team','opponent_team','completions','attempts','passing_yards','passing_tds','passing_interceptions','sacks_suffered','carries','rushing_yards','rushing_tds','receptions','targets','receiving_yards','receiving_tds','receiving_air_yards','special_teams_tds','fumble_recovery_tds','def_tds','fg_made','pat_made','def_tackles_solo','def_tackle_assists','def_tackles_with_assist','def_sacks','target_share']
P=pd.concat([pd.read_csv(f'{R}spw_{y}.csv.gz',usecols=keep,low_memory=False) for y in Y]); P['team']=fx(P.team); P['opponent_team']=fx(P.opponent_team)
ro=pd.concat([pd.read_csv(f'{R}ro_{y}.csv',low_memory=False,usecols=['season','gsis_id','espn_id','pfr_id','position','depth_chart_position','full_name']) for y in Y])
x=ro.dropna(subset=['gsis_id']).drop_duplicates(['gsis_id'],keep='last').set_index('gsis_id'); pfr=x.pfr_id.dropna(); g2p={b:a for a,b in pfr.items()}
S=pd.concat([pd.read_csv(f'{R}snap_{y}.csv.gz') for y in Y]); S['team']=fx(S.team); S['player_id']=S.pfr_player_id.map(g2p)
S=S.dropna(subset=['player_id']).drop_duplicates(['game_id','player_id'])
P=P.merge(S[['game_id','player_id','offense_snaps','offense_pct','defense_snaps','defense_pct']],on=['game_id','player_id'],how='left')
G=g.set_index('game_id'); P=P[P.game_id.isin(G.index)]
P['home']=(P.team==P.game_id.map(G.home_team)).astype(int); sp=P.game_id.map(G.spread_line)     # positive = home favored
P['fav']=np.where(P.home==1,sp,-sp); P['total']=P.game_id.map(G.total_line); P['roof']=P.game_id.map(G.roof); P['wind']=P.game_id.map(G.wind); P['temp']=P.game_id.map(G.temp); P['date']=P.game_id.map(G.gameday); P['imp']=P.total/2+P.fav/2
P=P.fillna({c:0 for c in ['completions','attempts','passing_yards','passing_tds','passing_interceptions','carries','rushing_yards','rushing_tds','receptions','targets','receiving_yards','receiving_tds','special_teams_tds','def_tds','fumble_recovery_tds','receiving_air_yards']})
P['td']=P.rushing_tds+P.receiving_tds+P.special_teams_tds+P.def_tds+P.fumble_recovery_tds
P['pos']=P.position_group.where(P.position_group.isin(['QB','RB','WR','TE']),None); P.loc[P.position=='FB','pos']='RB'
P.to_pickle('players.pkl'); g.to_pickle('games.pkl'); print('player games',P.shape, P.pos.value_counts().to_dict(), 'snap match', P[P.pos.notna()].offense_snaps.notna().mean())
use=['game_id','season','week','season_type','posteam','defteam','play_type','qb_dropback','pass_attempt','rush_attempt','sack','complete_pass','yards_gained','receiving_yards','rushing_yards','passing_yards','air_yards','yards_after_catch','pass_length','pass_location','run_location','run_gap','receiver_player_id','rusher_player_id','passer_player_id','touchdown','td_player_id','epa','success','xpass','down','ydstogo','yardline_100','qtr','wp','pass_defense_1_player_id','pass_defense_2_player_id','solo_tackle_1_player_id','interception_player_id','two_point_attempt','qb_scramble','qb_kneel','qb_spike','shotgun','no_huddle','goal_to_go']
B=pd.concat([pd.read_csv(f'{R}pbp_{y}.csv.gz',usecols=use,low_memory=False) for y in Y])
B=B[(B.two_point_attempt!=1)&(B.play_type.isin(['pass','run','qb_kneel','qb_spike']))].copy(); B['posteam']=fx(B.posteam); B['defteam']=fx(B.defteam); B.to_pickle('pbp.pkl'); print('plays',B.shape)
