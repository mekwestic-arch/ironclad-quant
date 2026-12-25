import json, numpy as np, pandas as pd
def fair(a,b):   # odds -> chance for the first player, margin taken out with the power method
    a=np.asarray(a,float); b=np.asarray(b,float); pa,pb=1/a,1/b; m=pa+pb-1; ok=(m>-.02)&(m<.15); lo=np.full(len(a),.4); hi=np.full(len(a),4.)
    for _ in range(45):
        k=(lo+hi)/2; f=pa**k+pb**k; up=f>1; lo=np.where(up,k,lo); hi=np.where(up,hi,k)
    return np.where(ok,pa**((lo+hi)/2),np.nan)
def load():
    R=[]
    for l in open('/home/claude/ten/study/master.jsonl'):
        x=json.loads(l); s=x['sets']; g1=sum(min(q[0],7) if q[0]<20 else 7 for q in s); g2=sum(min(q[1],7) if q[1]<20 else 7 for q in s); s1=sum(q[0]>q[1] for q in s); s2=sum(q[1]>q[0] for q in s); st=x.get('st') or [None,None]; z=lambda q:(q if q else [np.nan]*9)
        rk=x.get('rk') or [None,None]; k=x.get('k')
        R.append([x['i'],x['sex'],x['t'],x['ev'],x['lv'],x['cup'],x['sf'],x['rd'],x['a'],x['b'],x['na'],x['nb'],x['win'],x['ret'],x['wo'],x.get('min'),x.get('bo') or (5 if x['sex']=='m' and x['lv']==4 and x['rd']>=4 else 3),g1,g2,s1,s2,len(s),*(x['oo']),*(x['oc']),rk[0],rk[1],*z(st[0]),*z(st[1]),x['v'],1 if k else 0,(k or {}).get('vol')])
    S=['svpt','in1','w1','w2','ace','df','sg','bps','bpf']
    d=pd.DataFrame(R,columns=['i','sex','t','ev','lv','cup','sf','rd','a','b','na','nb','win','ret','wo','min','bo','g1','g2','s1','s2','ns','oo1','oo2','oc1','oc2','r1','r2']+[k+'a' for k in S]+[k+'b' for k in S]+['v','kal','vol'])
    d['pc']=fair(d.oc1.astype(float),d.oc2.astype(float)); d['po']=fair(d.oo1.astype(float),d.oo2.astype(float)); d['y']=(d.win==1).astype(float); d['dt']=pd.to_datetime(d.t,unit='ms'); d['yr']=d.dt.dt.year; return d
if __name__=='__main__':
    d=load(); d.to_pickle('/home/claude/ten/study/d.pkl'); print(d.shape); print(d[d.lv>=2].groupby(['sex','yr']).agg(n=('i','size'),pc=('pc',lambda s:s.notna().sum()),st=('svpta',lambda s:s.notna().sum()),kal=('kal','sum'),ret=('ret','mean'),wo=('wo','mean')))
    q=d[(d.lv>=2)&(d.ret==0)&(d.wo==0)&(d.ns>=2)&(d.win>0)]; print('score against winner', ((q.s1>q.s2)!=(q.y==1)).mean()); print(q[(q.s1>q.s2)!=(q.y==1)].sample(5,random_state=1)[['dt','ev','na','nb','s1','s2','win','v']])
