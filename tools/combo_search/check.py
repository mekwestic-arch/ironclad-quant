import pandas as pd,numpy as np,json,glob,subprocess
R=pd.read_pickle('d/R.pkl'); X=pd.read_pickle('d/X.pkl')
a=R[~R.m.isin(['STL','BLK','S+B'])]; print('8 stats: lines',len(a),'overs hit',a.over.sum(),'(browser: 35283 / 17123)','ROI over',round(((a.over*a.do)-1).mean()*100,2),'under',round((((~a.over)*a.du)-1).mean()*100,2))
def cse(v,g): s=pd.Series(v-v.mean()).groupby(g.values).sum(); return np.sqrt((s**2).sum())/len(v)
R['e']=R.over-R.fair; print('all: over minus fair',round(R.e.mean()*100,2),'+-',round(cse(R.e,R.gid)*100,2)); print(R.groupby('m').apply(lambda d:pd.Series(dict(n=len(d),hit=d.over.mean()*100,fair=d.fair.mean()*100,diff=d.e.mean()*100,se=cse(d.e,d.gid)*100))).round(1))
R['b']=pd.cut(R.fair,[0,.4,.45,.48,.5,.52,.55,.6,1]); print(R.groupby('b',observed=True).apply(lambda d:pd.Series(dict(n=len(d),hit=d.over.mean()*100,fair=d.fair.mean()*100,diff=d.e.mean()*100,se=cse(d.e,d.gid)*100))).round(1))
# closing contamination: compare with our own last pre-tip snapshot
NM={'PTS':'Total Points','REB':'Total Rebounds','AST':'Total Assists','3PM':'Total 3-Point Field Goals','P+R':'Total Points and Rebounds','P+A':'Total Points and Assists','R+A':'Total Assists and Rebounds','PRA':'Total Points, Rebounds, and Assists'}
q=[]
for D in sorted(R.D.unique()):
    if D<'20261217': continue
    for gid in R[R.D==D].gid.unique():
        try: s=json.loads(subprocess.run(['git','-C','/tmp/wt','show',f'origin/main:data/snapshots/nba/{D}/{gid}.json'],capture_output=True,text=True,check=True).stdout)
        except Exception: continue
        for i,r in R[(R.gid==gid)&R.m.isin(NM)].iterrows():
            h=[x for x in s['props'].get(f'{r.pid}|{NM[r.m]}',[]) if x[0]<s['start']]
            if h and h[-1][1] is not None:
                d=lambda a:1+float(a)/100 if float(a)>0 else 1-100/float(a)
                try: o,u=d(h[-1][2]),d(h[-1][3])
                except Exception: continue
                q.append((r.line-h[-1][1],r.y-h[-1][1],r.fair-(1/o)/(1/o+1/u),r.over,r.fair,h[-1][1]))
q=pd.DataFrame(q,columns='dl ys df over fair sl'.split()); print('snapshot compare',len(q),'same line',(q.dl==0).mean().round(3)); 
z=q[q.dl!=0]; print('line differs',len(z),'moved toward final result',(np.sign(z.dl)==np.sign(z.ys-z.dl/2)).mean().round(3),'median |diff|',z.dl.abs().median(),'max',z.dl.abs().max())
w=q[(q.dl==0)&(q.df.abs()>=.01)]; print('same line, price moved 1+pt',len(w),'corr with over',np.corrcoef(w.df,w.over-w.fair+w.df)[0,1].round(3))
