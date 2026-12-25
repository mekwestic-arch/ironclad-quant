"""2025 as if it were being played: how close is the guessed route mix to the charted one, receiver by receiver? And do his earlier seasons help the guess?"""
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
from sklearn.metrics import log_loss
X=pd.read_pickle('/home/claude/nfl/role/X4.pkl'); fs=['out','dout','hitch','slant','cross','dig','go','post','corner','screen','swing','wheel','angle']; g=['g_'+f for f in fs]
for yr in (2024,2025):
    T=X[(X.season==yr)&X.receiver_player_id.notna()&X.f.notna()&(X.q==0)].copy(); past=X[(X.season<yr)&X.receiver_player_id.notna()&X.f.notna()&(X.q==0)]; lg=past.f.value_counts(normalize=True).reindex(fs,fill_value=0).values+1e-4; lg/=lg.sum()
    cnt=past.assign(w=.6**(yr-past.season)).pivot_table(index='receiver_player_id',columns='f',values='w',aggfunc='sum',fill_value=0).reindex(columns=fs,fill_value=0); H={i:v for i,v in zip(cnt.index,cnt.values)}; G=T[g].values; y=T.f.map({f:i for i,f in enumerate(fs)}).values
    print(yr,'guess alone: loss',round(log_loss(y,G,labels=range(13)),3))
    best=None
    for k in (20,40,80):
        for al in (.5,.75,1):
            pr=np.array([((H.get(i,np.zeros(13))+k*lg)/(H.get(i,np.zeros(13)).sum()+k)/lg)**al for i in T.receiver_player_id]); B=G*pr; B/=B.sum(1,keepdims=True); l=log_loss(y,B,labels=range(13)); 
            if best is None or l<best[0]: best=(l,k,al,B)
    print('   with his earlier seasons: loss',round(best[0],3),'k',best[1],'power',best[2]); B=best[3]
    t=T.groupby('receiver_player_id'); n=t.size(); ok=n[n>=40].index; true=T.pivot_table(index='receiver_player_id',columns='f',values='y',aggfunc='size',fill_value=0).reindex(columns=fs,fill_value=0).loc[ok]; true=true.div(true.sum(1),axis=0)
    a=pd.DataFrame(G,columns=fs,index=T.receiver_player_id).groupby(level=0).mean().loc[ok]; b=pd.DataFrame(B,columns=fs,index=T.receiver_player_id).groupby(level=0).mean().loc[ok]; old=pd.DataFrame({i:(H.get(i,np.zeros(13))+15*lg)/(H.get(i,np.zeros(13)).sum()+15) for i in ok},index=fs).T; vet=[H.get(i,np.zeros(13)).sum()>=30 for i in ok]
    rows={f:[true[f].mean(),true[f].std(),np.corrcoef(true[f],a[f])[0,1],np.corrcoef(true[f],b[f])[0,1],np.corrcoef(true[f][vet],old[f][vet])[0,1],(true[f]-a[f]).abs().mean(),(true[f]-b[f]).abs().mean()] for f in fs[:10]}; print(pd.DataFrame(rows,index=['share','spread','corr guess','corr guess+past','corr past alone (vets)','miss guess','miss guess+past']).T.round(3).to_string()); print('receivers',len(ok),'veterans',sum(vet))
