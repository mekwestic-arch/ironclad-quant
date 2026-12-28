import re,subprocess,json,numpy as np,pandas as pd
src=open('cal.py').read().replace("print(len(rows),rows[0]); ","");exec(src)
B=json.loads(subprocess.check_output(['node','--input-type=module','-e',"const {B}=await import('/home/claude/v4n/engine/core/espn.mjs');console.log(JSON.stringify(B))"]))
K=pd.DataFrame([(d,g,s,k,b,a,r[{'PTS':B['pts'],'REB':B['reb'],'AST':B['ast'],'3PM':B['tpm']}[s]]>=k) for d,g,p,s,k,b,a,r in rows if r and s in('PTS','REB','AST','3PM')],columns='d g s k bid ask y'.split())
K['m']=(K.bid+K.ask)/200;K['sp']=K.ask-K.bid;K=K[(K.m>.02)&(K.m<.98)&(K.sp<=6)]
print(len(K),K.d.min(),K.d.max())
K['r']=K.y-K.m
def show(t,by):
    for n,g in t.groupby(by,observed=True):
        gg=g.groupby('g').r.sum();print(n,len(g),'price %.3f hit %.3f'%(g.m.mean(),g.y.mean()),'diff %+.3f z %.2f'%(g.r.mean(),gg.sum()/np.sqrt((gg**2).sum())))
K['b']=pd.cut(K.m,[0,.1,.2,.35,.5,.65,.8,.9,1]);show(K,'b')
t=K[K.sp<=3];print('tight');show(t,'b');print('by stat 55-92c tight');show(t[(t.m>.55)&(t.m<.92)],'s')
t2=t[(t.m>.55)&(t.m<.92)];print('halves');show(t2.assign(h=pd.cut(t2.d,[0,20261115,20261201,20261215,20261231])),'h')
c=t2.ask/100;cost=c+.07*c*(1-c);print('likely at Kalshi ask+fee ROI',(t2.y/cost-1).mean(),' at ask without fee',(t2.y/c-1).mean(),' at mid',(t2.y/t2.m-1).mean())
g=(t2.y/c-1).groupby(t2.g).agg(['sum','size']);r=(t2.y/c-1);print('z no fee',g['sum'].sum()/np.sqrt((g['sum']**2).sum()))
# walk forward: logit(p') = a*logit(p)+b learned on earlier days
from scipy.optimize import minimize
L=lambda p:np.log(p/(1-p));S=lambda x:1/(1+np.exp(-x));days=sorted(K.d.unique());out=[]
K['lp']=L(K.m)
for i in range(14,len(days),1):
    tr=K[K.d<days[i]];te=K[K.d==days[i]]
    if i%7==0 or i==14:
        f=lambda w:-np.mean(np.where(tr.y,np.log(S(w[0]*tr.lp+w[1])),np.log(1-S(w[0]*tr.lp+w[1]))))+2000/len(tr)*0.01*((w[0]-1)**2+w[1]**2)
        w=minimize(f,[1,0]).x
    q=S(w[0]*te.lp+w[1]);ll=lambda p:-np.where(te.y,np.log(p),np.log(1-p));out.append((days[i],(ll(te.m)-ll(q)).sum(),len(te)))
o=np.array(out);print('calibration gain per 1000 lines %.3f'%(1000*o[:,1].sum()/o[:,2].sum()),'z %.2f'%(o[:,1].sum()/np.sqrt((o[:,1]**2).sum())),'better on',(o[:,1]>0).sum(),'of',len(o),'last weights',w)
