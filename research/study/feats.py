import numpy as np, pandas as pd, json, glob, numba as nb
from elo import E, ll
from sr import SR, zs, matchp
ids=json.load(open('ids.json'))['t']
# who they are, from the tour files: hand, height, country, birth date
B={}
for y in range(2021,2027):
    for f,s in ((f'{y}.csv','m'),(f'{y}_challenger.csv','m'),(f'atp_quali_{y}_atp_quali.csv','m'),(f'{y}_wta.csv','w')):
        t=pd.read_csv('/home/claude/ten/raw/tml/'+f,low_memory=False); dt=pd.to_datetime(t.tourney_date.astype(str).str[:8],format='%Y%m%d',errors='coerce')
        for w in ('winner','loser'):
            for k,h,ht,c,a,q in zip(t[w+'_id'],t[w+'_hand'],t[w+'_ht'],t[w+'_ioc'],t[w+'_age'],dt):
                i=ids.get(f'{s}{k}')
                if i is None: continue
                b=B.setdefault((s,i),{}); 
                if h in('R','L'): b['h']=h
                if ht==ht and ht>150: b['ht']=ht
                if isinstance(c,str): b['c']=c
                if a==a and a>13 and 'b' not in b and q==q: b['b']=q-pd.Timedelta(days=a*365.25)
@nb.njit(cache=True)
def ctx(a,b,day,mins,ret,win,n,resid):
    N=len(a); F=np.zeros((N,2,10)); H=40; hd=np.full((n,H),-1e9); hm=np.zeros((n,H)); hr=np.zeros((n,H)); ptr=np.zeros(n,np.int64); lr=np.full(n,-1e9); f5=np.zeros(n); wn=np.zeros(n)
    for i in range(N):
        for s in range(2):
            p=a[i] if s==0 else b[i]; last=1e9; m1=m3=m7=m14=c7=c30=0.
            for j in range(H):
                g=day[i]-hd[p,j]
                if g<1e8 and g>=0:
                    if g<last: last=g
                    if g<=1.4: m1+=hm[p,j]
                    if g<=3.4: m3+=hm[p,j]
                    if g<=7.4: m7+=hm[p,j]; c7+=1
                    if g<=14.4: m14+=hm[p,j]
                    if g<=30.4: c30+=1
            F[i,s,0]=min(last,400); F[i,s,1]=m1; F[i,s,2]=m3; F[i,s,3]=m7; F[i,s,4]=m14; F[i,s,5]=c7; F[i,s,6]=c30; F[i,s,7]=day[i]-lr[p]; F[i,s,8]=f5[p]; F[i,s,9]=wn[p]
        for s in range(2):
            p=a[i] if s==0 else b[i]; j=ptr[p]%H; hd[p,j]=day[i]; hm[p,j]=mins[i]; ptr[p]+=1; r=resid[i]*(1 if s==0 else -1); f5[p]=f5[p]*.75+r*.25
            won=(win[i]==1)==(s==0)
            wn[p]=(wn[p]+1 if wn[p]>0 else 1) if won else (wn[p]-1 if wn[p]<0 else -1)
            if ret[i] and not won: lr[p]=day[i]
    return F
def h2h(a,b,resid,y,day):
    D={}; o=np.zeros((len(a),4))
    for i,(p,q) in enumerate(zip(a,b)):
        k=(p,q) if p<q else (q,p); s=1 if p<q else -1; v=D.get(k)
        if v: o[i]=(s*v[0]/(v[1]+2),v[1],s*v[2],day[i]-v[3])
        v=v or [0,0,0,0]; D[k]=[v[0]+s*resid[i],v[1]+1,v[2]+s*(1 if y[i] else -1),day[i]]
    return o
def build(sex):
    e=E(sex); pe=np.load(f'elo_{sex}.npy',allow_pickle=True).item(); oe,be=e.go(pe); s=SR(sex); ps=np.load(f'sr_{sex}.npy',allow_pickle=True).item(); os_,bs=s.go(ps); q=e.q.copy(); q['ze']=oe*np.log(10)/400; q['zs3']=zs(os_,np.full(len(q),3)); q['zs']=zs(os_,s.bo); q['spa']=os_[:,0]; q['spb']=os_[:,1]; q['Sa'],q['Ra'],q['Sb'],q['Rb'],q['na_'],q['nb_']=bs.T; q['Oe']=be[:,4]*np.log(10)/400
    pr=1/(1+np.exp(-1.6*q.ze.values)); res=np.where(e.gs>=0,(e.gs-.5)-.1*np.tanh(q.ze.values),0.); mins=q['min'].fillna((q.g1+q.g2)*4.3).clip(0,330).values
    F=ctx(e.a,e.b,e.day,mins,e.ret,q.win.values,e.n,res); nm=['rest','m1','m3','m7','m14','c7','c30','lret','form','streak']
    for j,k in enumerate(nm): q[k+'_a']=F[:,0,j]; q[k+'_b']=F[:,1,j]
    h=h2h(e.a,e.b,e.y-pr,e.y,e.day); q['h2r'],q['h2n'],q['h2w'],q['h2d']=h.T
    for z in 'ab':
        bb=[B.get((sex,i),{}) for i in q[z]]; q['hand_'+z]=[x.get('h','R') for x in bb]; q['ht_'+z]=[x.get('ht',np.nan) for x in bb]; q['ioc_'+z]=[x.get('c','') for x in bb]; q['age_'+z]=(q.dt-pd.to_datetime([x.get('b',pd.NaT) for x in bb])).dt.days/365.25
    q['zc']=np.log(q.pc/(1-q.pc)); q['zo']=np.log(q.po/(1-q.po)); return q
if __name__=='__main__':
    x=pd.concat([build('m'),build('w')]); x.to_pickle('x.pkl'); print(x.shape); print(x[x.lv>=2][['ze','zs','rest_a','m7_a','form_a','h2n','age_a','ht_a','zc']].describe().round(2))
