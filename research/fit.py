"""What moves a player off his usual numbers. Poisson-style fit with errors grouped by game."""
import pandas as pd, numpy as np, sys, warnings; warnings.filterwarnings('ignore')
from usual import S
P=pd.read_pickle('p2.pkl'); P['dome']=P.roof.isin(['dome','closed']).astype(float); P['windy']=np.clip(P.wind.fillna(0)-10,0,15)/10*(1-P.dome); P['cold']=np.clip(35-P.temp.fillna(60),0,40)/20*(1-P.dome); P['tot']=(P.total-44)/7; P['fav7']=P.fav/7; P['limp']=np.log(np.clip(P.imp,8,40)/22.5)
P['me_back']=0.0
def fit(y,u,X,g,it=30):
    X=np.c_[np.ones(len(y)),X]; b=np.zeros(X.shape[1]); off=np.log(u); b[0]=np.log(y.sum()/u.sum())
    for _ in range(it):
        mu=np.exp(off+X@b); A=X.T@(X*mu[:,None]); d=np.linalg.solve(A+1e-9*np.eye(len(b)),X.T@(y-mu)); b+=d
        if abs(d).max()<1e-8: break
    mu=np.exp(off+X@b); r=X*(y-mu)[:,None]; gi=pd.factorize(g)[0]; M=np.zeros((gi.max()+1,X.shape[1])); np.add.at(M,gi,r); I=np.linalg.inv(X.T@(X*mu[:,None])); V=I@(M.T@M)@I; return b,np.sqrt(np.diag(V)),mu
def run(s,pos,lo,feat,seas=(2020,2026),show=True):
    m=P.pos.isin(pos)&(P['u_'+s]>=lo)&P.season.between(*seas)&(P['n_'+s]>1.2)&P.total.notna(); d=P[m]; X=d[feat].fillna(0).values.astype(float); y=d[S[s]].clip(lower=0).values.astype(float); b,se,mu=fit(y,d['u_'+s].values,X,d.game_id.values)
    if show: print(f"{s:5s} {'/'.join(pos):8s} n={len(d):6d} base x{np.exp(b[0]):.2f} | "+'  '.join(f'{f} {c:+.2f} (t {c/e:.1f})' for f,c,e in zip(feat,b[1:],se[1:])))
    return b,d
if __name__=='__main__':
    base=['fav7','tot','dome','windy','cold']
    print('--- one season-block at a time is checked later; this is everything 2020-2026')
    run('RUSH',['RB'],20,['pos_RUSH','pos_CAR','vc','bc']+base); run('RUSH',['RB'],20,['pos_RUSH_all','vc','bc']+base); run('CAR',['RB'],6,['pos_RUSH','pos_CAR','vc','bc']+base)
    for ps in (['WR'],['TE'],['RB'],['WR','TE']):
        run('RECY',ps,15 if ps!=['RB'] else 8,['pos_RECY','all_RECY','pos_PASS','pos_ATT','vt','bt','qbq']+base); run('REC',ps,1.8,['pos_REC','all_RECY','pos_PASS','pos_ATT','vt','bt','qbq']+base)
    run('PASS',['QB'],140,['pos_PASS','pos_ATT','vt','bt']+base); run('PTD',['QB'],.7,['pos_PTD','pos_PASS','limp','vt','dome','windy']); run('ATT',['QB'],20,['pos_ATT','pos_PASS','vt']+base); run('CMP',['QB'],13,['pos_CMP','pos_PASS','vt']+base)
    for ps in (['RB'],['WR'],['TE']): run('TD',ps,.12,['pos_TD','all_TD','limp','fav7','vt' if ps!=['RB'] else 'vc','dome'])
    run('RR',['RB'],30,['pos_RR','pos_RUSH','all_RECY','vc','vt']+base)
