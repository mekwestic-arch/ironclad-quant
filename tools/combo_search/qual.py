import pandas as pd,numpy as np
def cse(v,g): s=pd.Series((v-v.mean()).values).groupby(g.values).sum(); return np.sqrt((s**2).sum())/len(v)
for t in ('','2025','2024','2023'):
    R=pd.read_pickle(f'/home/claude/combo/d/R{t}.pkl'); e=R.over-R.fair; ll=lambda p:-(np.log(np.where(R.over,p,1-p))).mean(); mo=R[R.line!=R.oline]
    print(t or '2026',len(R),'games',R.gid.nunique(),R.D.min(),R.D.max(),'over-fair',round(e.mean()*100,2),'+-',round(cse(e,R.gid)*100,2),'ROI over',round((R.over*R.do-1).mean()*100,1),'under',round(((~R.over)*R.du-1).mean()*100,1),'vig',round((1/R.do+1/R.du).mean(),3),'LL',round(ll(R.fair),4),'| moved',round(len(mo)/len(R),2),'MAE open/close',round((R.y-R.oline).abs().mean(),3),round((R.y-R.line).abs().mean(),3),'| hi',round(R[R.fair>.57].over.mean()-R[R.fair>.57].fair.mean(),3),'lo',round(R[R.fair<.43].over.mean()-R[R.fair<.43].fair.mean(),3))
