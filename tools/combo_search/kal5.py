import pandas as pd,numpy as np,gzip,json,subprocess
from collections import defaultdict
from datetime import datetime,timezone
from side import R,X,st
from kal2 import K,fee,res
S=R.S.values; print('A) hot streak + line raised, Under, sportsbook prices, by season')
for nm,c in(('hit 3 straight + line raised',['last:3over','mkt:lineRaised']),('hot 5 + 3 straight + raised',['form:hot5','last:3over','mkt:lineRaised']),('hot 5 + raised',['form:hot5','mkt:lineRaised'])):
    m=(X[c].values==1).all(1); print('  ',nm,st(m,-1),[st(m&(S==s),-1)[2] for s in(2023,2024,2025,2026)])
raw={}
for l in gzip.open('d/kalshi.jsonl.gz'):
    m=json.loads(l)
    if m.get('c'): raw[m['t']]=m
key={}
from kal import nk,ST,box
import re
print('\nB) limit orders on the Over: place it hours before tip, filled only if the asking price later comes down to you')
rows=[]
for t,m in raw.items():
    h=re.match(r'^(.+?):\s*(\d+)\+',m['s'] or '')
    b=h and box[m['g']].get(nk(h[1]))
    if not b or m['res'] not in('yes','no'): continue
    c=[x for x in m['c'] if x[0]<=0 and x[1] is not None and x[2] is not None]; y=m['res']=='yes'
    key[(m['g'],b[0],ST[t.split('-')[0]],int(h[2]))]=(c,y)
    for w in(-360,-180):
        a=[x for x in c if x[0]<=w]
        if not a or a[-1][1]<=0 or a[-1][2]>=100 or a[-1][2]-a[-1][1]>8: continue
        bid,ask=a[-1][1],a[-1][2]; later=[x[2] for x in c if x[0]>a[-1][0]]
        for nm,p in(('at the bid',bid),('at the middle',(bid+ask)/2)):
            rows.append((w,nm,p/100,min(later,default=999)<=p,y,m['g'],'y')); 
        lb=[100-x[1] for x in c if x[0]>a[-1][0]]
        for nm,p in(('at the bid',100-ask),('at the middle',100-(bid+ask)/2)): rows.append((w,nm,p/100,min(lb,default=999)<=p,not y,m['g'],'n'))
L=pd.DataFrame(rows,columns='w nm p fill win g side'.split())
for (sd,w,nm),d in L.groupby(['side','w','nm']):
    f=d[d.fill]; r,se=res((f.p+.25*fee(f.p)).values,f.win.values,f.g); u,_=res((d.p+.25*fee(d.p)).values,d.win.values,d.g); print(f"   {'Over ' if sd=='y' else 'Under'} {-w//60}h before, {nm:14} filled {len(f)/len(d)*100:4.0f}%  filled orders {r:+5.1f}% +-{se:.1f}   (if every order filled {u:+5.1f}%)")
print('\nC) does Kalshi lag DraftKings during the day? (Dec 17-23, same minute)')
NM={'Total Points':'PTS','Total Rebounds':'REB','Total Assists':'AST','Total 3-Point Field Goals':'3PM'}; dc=lambda a:(lambda v:1+v/100 if v>0 else 1-100/v)(float(a)); out=[]
fl=subprocess.run(['git','-C','/tmp/wt','ls-tree','-r','--name-only','origin/main','data/snapshots/nba'],capture_output=True,text=True).stdout.split()
for f in fl:
    s=json.loads(subprocess.run(['git','-C','/tmp/wt','show','origin/main:'+f],capture_output=True,text=True).stdout); tip=datetime.fromisoformat(s['start'].replace('Z','+00:00')).timestamp()
    for k,h in s['props'].items():
        pid,t=k.split('|'); q=NM.get(t)
        if not q: continue
        hh=[(datetime.fromisoformat(x[0].replace('Z','+00:00')).timestamp(),x[1],x[2],x[3]) for x in h]
        for line in {x[1] for x in hh if x[1] is not None}:
            z=key.get((s['eventId'],pid,q,int(line+.5)))
            if not z: continue
            c,y=z
            for j,(o,b,a,_) in enumerate(c):
                ts=tip+o*60; e=[x for x in hh if x[0]<=ts]
                if not e or e[-1][1]!=line or b<=0 or a>=100 or a-b>6 or o>-60: continue
                try: p=(1/dc(e[-1][2]))/(1/dc(e[-1][2])+1/dc(e[-1][3]))
                except Exception: continue
                fresh=ts-e[-1][0]<=3600; prev=[x for x in e if x[0]<e[-1][0]]; up=bool(prev) and prev[-1][1] is not None and prev[-1][1]<line
                nx=c[j+1] if j+1<len(c) else None; en=c[-1]; out.append((s['eventId'],p*100,b,a,y,(nx[1]+nx[2])/2 if nx else np.nan,(en[1]+en[2])/2,fresh,up,o))
Q=pd.DataFrame(out,columns='g dk bid ask y nxt end fresh up o'.split()); Q['mid']=(Q.bid+Q.ask)/2; Q['gap']=Q.dk-Q.mid; print('   comparisons',len(Q),'markets-hours; avg gap',round(Q.gap.mean(),2),'sd',round(Q.gap.std(),2))
for lo,hi in((-20,-4),(-4,-2),(-2,2),(2,4),(4,6),(6,30)):
    d=Q[(Q.gap>=lo)&(Q.gap<hi)]
    if len(d)<20: print('  ',lo,hi,'few',len(d)); continue
    cost=(d.ask/100+fee(d.ask/100)).values; r,se=res(cost,d.y.values,d.g); print(f'   DraftKings {lo:+} to {hi:+} vs Kalshi: n={len(d):6} Kalshi 1h later {(d.nxt-d.mid).mean():+.2f}c, by tip {(d.end-d.mid).mean():+.2f}c | buying the Over: {r:+.1f}% +-{se:.1f}')
