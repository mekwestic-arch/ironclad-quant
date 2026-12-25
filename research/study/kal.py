import json,gzip,glob,numpy as np,pandas as pd
K=[]
for f in sorted(glob.glob('/home/claude/ten/raw/q?.json.gz')): K+=json.load(gzip.open(f))
want={r[0]:r[1] for r in json.load(gzip.open('/tmp/rt/want.json.gz'))}; q={want[r[0]]:r for r in K}; M={}
for l in open('master.jsonl'):
    x=json.loads(l)
    if 'k' in x:
        for s_ in ('t','o'):
            if x['k'][s_] in q: M[x['k'][s_]]=(x,s_=='o')
R=[]
for i,r in q.items():
    x,fl=M.get(i,(None,0))
    if not x: continue
    if fl: bad_=1
    # the ticker we asked for belongs to the first player
    a=r[2]; g=lambda s:(a[s] or [None]*5); h=r[3]; at=lambda hrs:next(([c[1],c[2]] for c in reversed(h) if c[0]<=-hrs*3600),[None,None])
    R.append((x['i'],fl,r[1],*g(0)[:5],*g(1)[1:3],*g(3)[1:3],*at(3),*at(6),*at(12),*at(24),x['k']['vol'],x['k']['res'],x['k']['t'],r[4]))
k=pd.DataFrame(R,columns='i flip T ago bid ask last oi b15 a15 b45 a45 b3 a3 b6 a6 b12 a12 b24 a24 vol res tick nc'.split()).set_index('i'); print('flipped',k.flip.sum()); k.to_pickle('k.pkl'); print(len(k)); print(k[['ago','bid','ask','oi','vol']].describe().round(1)); s=(k.ask-k.bid); print('spread',s.describe(percentiles=[.1,.25,.5,.75,.9,.95]).round(1).to_dict(),'missing',k.bid.isna().mean())
d=pd.read_pickle('d.pkl').set_index('i'); j=k.join(d[['sex','lv','y','win','pc','po','ret','ev','na','nb','dt']]); j['mid']=(j.bid+j.ask)/200; print('result agrees',((j.res==1)==(j.y==1)).mean()); print(j.groupby(['sex','lv']).agg(n=('mid','size'),ok=('mid',lambda s:s.notna().mean()),sp=('ask',lambda s:0),vol=('vol','median')))
j['spr']=j.ask-j.bid; print(j.groupby(['sex','lv']).spr.describe(percentiles=[.25,.5,.75,.9]).round(1))
ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
for (s,l),g in j[(j.spr<=6)&j.mid.between(.01,.99)].groupby(['sex','lv']):
    c=g[g.pc.notna()]; print(s,l,len(g),'kalshi ll',round(ll(g.mid,g.y),4),'| same matches n',len(c),'kalshi',round(ll(c.mid,c.y),4) if len(c) else '','pinnacle close',round(ll(c.pc,c.y),4) if len(c) else '')
