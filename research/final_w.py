"""Final matchup weights: fitted 2020-2025, checked on 2026, then against sportsbook prices."""
from fit import *
import fit
fit.P=pd.read_pickle('p4.pkl'); P=fit.P; P['dome']=P.roof.isin(['dome','closed']).astype(float); P['windy']=np.clip(P.wind.fillna(0)-10,0,15)/10*(1-P.dome); P['tot']=(P.total-44)/7; P['fav7']=P.fav/7; P['limp']=np.log(np.clip(P.imp,8,40)/22.5)
P['sucr']=P.d_suc; ctx=['fav7','tot','dome','windy']
M={('RECY','WR'):(15,['pos_RECY','d_ypd','zone_x'],['vt','bt','qbq']+ctx),('RECY','TE'):(12,['pos_RECY','d_ypd'],['vt','bt','qbq']+ctx),('RECY','RB'):(8,['pos_RECY','d_ypd'],['vt','bt']+ctx),
 ('REC','WR'):(1.8,['pos_REC','d_suc','zone_x'],['vt','bt','qbq']+ctx),('REC','TE'):(1.6,['pos_REC','d_suc'],['vt','bt','qbq']+ctx),('REC','RB'):(1.3,['pos_REC','d_suc'],['vt','bt']+ctx),
 ('RUSH','RB'):(20,['pos_RUSH_all','d_ypc','d_rsuc'],['vc','bc']+ctx),('CAR','RB'):(6,['pos_CAR','d_rsuc'],['vc','bc']+ctx),('RR','RB'):(30,['pos_RR','d_ypc','d_rsuc','d_ypd'],['vc','bc']+ctx),
 ('PASS','QB'):(140,['pos_PASS','d_ypd','d_sack'],['vt','CB_out']+ctx),('PTD','QB'):(.7,['pos_PTD','d_epa'],['limp','vt','windy']),('CMP','QB'):(13,['pos_CMP','d_suc'],['vt','CB_out']+ctx),('ATT','QB'):(20,['pos_ATT'],['vt']+ctx),
 ('TD','RB'):(.12,['pos_TD','d_epa','d_repa'],['limp','vc','fav7']),('TD','WR'):(.12,['pos_TD','all_TD'],['limp','vt','dome']),('TD','TE'):(.12,['pos_TD','all_TD'],['limp','vt'])}
out={}
if __name__=='__main__':
    for (s,q),(lo,de,cx) in M.items():
        f=de+cx; b,d=run(s,[q],lo,f,seas=(2020,2025),show=False)
        m=P.pos.eq(q)&(P['u_'+s]>=lo)&P.season.eq(2026)&(P['n_'+s]>1.2)&P.total.notna(); t=P[m]; w=dict(zip(f,b[1:])); D=sum(w[k]*t[k].fillna(0) for k in de).values; C=sum(w[k]*t[k].fillna(0) for k in cx).values
        bb,se,_=fit.fit(t[S[s]].clip(lower=0).values.astype(float),t['u_'+s].values*np.exp(b[0]),np.c_[D,C],t.game_id.values)
        out[(s,q)]=(b[0],w,de,cx); print(f"{s:4s} {q} n={len(t):4d} spread of defense part {D.std():.3f}  2026 slope: defense {bb[1]:+.2f} (se {se[1]:.2f})  everything else {bb[2]:+.2f} (se {se[2]:.2f}) | "+' '.join(f'{k}={v:+.2f}' for k,v in w.items()))
    import pickle; pickle.dump(out,open('w.pkl','wb'))
