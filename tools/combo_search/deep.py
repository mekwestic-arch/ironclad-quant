from run import *
write('d/all.bin')
o,t=scan('d/all.bin',4,150,top=400); print('DEPTH 4',o[0],round(t),'s',flush=True)
L=[l.split() for l in o[1:]]
for r in L[:12]: print(f"{float(r[6]):6.2f} {float(r[5])*100:+5.1f} n={r[4]:>5} {lab(r)}")
print('best Overs'); 
for r in [r for r in L if float(r[6])>0][:12]: print(f"{float(r[6]):6.2f} {float(r[5])*100:+5.1f} n={r[4]:>5} {lab(r)}")
o,t=scan('d/all.bin',4,150,reps=60); mz=np.array(o[1].split(),float); print('luck alone median',np.median(mz).round(2),'95th',np.quantile(mz,.95).round(2),round(t),'s',flush=True)
# walk-forward: pick the best combos on everything before a cut, bet them in the next block
days=sorted(R.D.unique()); cuts=[days[i] for i in(18,26,34,42)]+['99']; X_=X.values.astype(bool); E_=R.e.values
def memb(r): 
    m=np.ones(len(R),bool)
    for k in r[:4]:
        if int(k)>=0: m&=X_[:,int(k)]
    return m
res=[]
for depth,minN in((1,150),(2,120),(3,120),(4,120)):
  for K in(5,25,100):
    for side in('over','under','both'):
        tot=[]; 
        for a,b in zip(cuts[:-1],cuts[1:]):
            sp=np.where(R.D<a,1,np.where(R.D<b,2,0)); f=f'd/wf{a}.bin'; write(f,split=sp)
            o,_=scan(f,depth,minN,top=3000)
            c=[l.split() for l in o[1:]]; c=[r for r in c if side=='both' or (float(r[6])>0)==(side=='over')][:K]
            sg=np.zeros(len(R)); 
            for r in c: sg+=memb(r)*np.sign(float(r[6]))
            te=(sp==2)&(sg!=0); s=np.sign(sg[te]); win=np.where(s>0,R.over[te],~R.over[te]); fair=np.where(s>0,R.fair[te],1-R.fair[te]); d=np.where(s>0,R.do[te],R.du[te])
            tot.append(pd.DataFrame(dict(w=win,f=fair,d=d,g=R.gid[te].values)))
        Z=pd.concat(tot); v=Z.w-Z.f; se=np.sqrt((v.groupby(Z.g).sum()-v.mean()*Z.groupby('g').size()).pow(2).sum())/len(v); roi=(Z.w/Z.f-1).mean()
        res.append((depth,K,side,len(Z),Z.w.mean()*100,Z.f.mean()*100,v.mean()*100,se*100,roi*100,((Z.w*Z.d)-1).mean()*100))
print(pd.DataFrame(res,columns='facts topK side bets hit fair diff se roi_fair roi_dk'.split()).round(1).to_string(index=False))
