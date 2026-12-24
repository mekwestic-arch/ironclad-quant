import gzip,json,re,unicodedata,numpy as np,pandas as pd
from collections import Counter,defaultdict
G={}; 
for l in gzip.open('d/espn.jsonl.gz'): g=json.loads(l); G[g['id']]=g
nk=lambda s:re.sub(r'\s+',' ',re.sub(r'\s+(jr|sr|ii|iii|iv|v)$','',re.sub(r"[.'’`]",'',unicodedata.normalize('NFD',s).encode('ascii','ignore').decode().lower()).replace('-',' '))).strip()
ST={'KXNBAPTS':'PTS','KXNBAREB':'REB','KXNBAAST':'AST','KXNBA3PT':'3PM'}; box={}
for gid,g in G.items():
    d={}
    for b in g['box']:
        for pid,name,pos,s0,dn,s in b['ath']:
            if s and s[0].isdigit() and int(s[0])>0: v=dict(zip(b['names'],s)); d[nk(name)]=(pid,dict(PTS=int(v['PTS']),REB=int(v['REB']),AST=int(v['AST']),**{'3PM':int(v['3PT'].split('-')[0])}))
    box[gid]=d
c=Counter(); rows=[]
for l in gzip.open('d/kalshi.jsonl.gz'):
    m=json.loads(l); s=ST[m['t'].split('-')[0]]; h=re.match(r'^(.+?):\s*(\d+)\+',m['s'] or ''); 
    if not h: c['nolabel']+=1; continue
    k=int(h[2]); b=box[m['g']].get(nk(h[1])); c['res '+str(m['res'])]+=1
    if not b: c['no box (did not play / name)']+=1; continue
    y=b[1][s]>=k; 
    if m['res'] in('yes','no'): c['result agrees' if (m['res']=='yes')==y else 'result DISAGREES']+=1
    else: continue
    if m['res']!=('yes' if y else 'no'): continue
    cs=[x for x in (m.get('c') or []) if x[0]<=0 and x[1] is not None and x[2] is not None]
    if not cs: c['no quotes']+=1; continue
    at=lambda t:next((x for x in reversed(cs) if x[0]<=t),None)
    a=at(0); q3=at(-175); q6=at(-355)
    rows.append(dict(gid=m['g'],D=m['ymd'],pid=b[0],name=h[1],m=s,k=k,y=y,off=a[0],bid=a[1],ask=a[2],b3=q3 and q3[1],a3=q3 and q3[2],o3=q3 and q3[0],b6=q6 and q6[1],a6=q6 and q6[2],vol=sum(x[3] for x in cs),totvol=float(m['vol'] or 0)))
K=pd.DataFrame(rows); K.to_pickle('d/K.pkl'); print(c); print(len(K),K.D.min(),K.D.max(),'games',K.gid.nunique())
print('offset of last quote (min)',K.off.value_counts().head(8).to_dict()); K['sp']=K.ask-K.bid; two=K[(K.bid>0)&(K.ask<100)]; print('two-sided',len(two),'spread cents quantiles',two.sp.quantile([.1,.25,.5,.75,.9]).tolist(),'traded before tip share',(two.vol>0).mean().round(2),'median contracts',two.vol.median())
