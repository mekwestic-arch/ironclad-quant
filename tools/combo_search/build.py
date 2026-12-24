import gzip,json,numpy as np,pandas as pd
from collections import defaultdict
from datetime import datetime,timedelta
import sys
SRC,TAG=(sys.argv+['espn',''])[1:3] if len(sys.argv)>2 else ('espn','')
G=[json.loads(l) for l in gzip.open(f'd/{SRC}.jsonl.gz')]
dec=lambda a:(lambda x:None if x is None or abs(x)<100 else (1+x/100 if x>0 else 1+100/-x))(100. if str(a).upper()=='EVEN' else (float(str(a).replace('+','')) if a not in(None,'') and str(a).replace('+','').replace('-','').replace('.','').isdigit() else None))
MK={'Total Points':'PTS','Total Rebounds':'REB','Total Assists':'AST','Total 3-Point Field Goals':'3PM','Total Points and Rebounds':'P+R','Total Points and Assists':'P+A','Total Assists and Rebounds':'R+A','Total Points, Rebounds, and Assists':'PRA','Total Steals':'STL','Total Blocks':'BLK','Total Steals and Blocks':'S+B'}
Y={'PTS':lambda g:g['pts'],'REB':lambda g:g['reb'],'AST':lambda g:g['ast'],'3PM':lambda g:g['tpm'],'P+R':lambda g:g['pts']+g['reb'],'P+A':lambda g:g['pts']+g['ast'],'R+A':lambda g:g['reb']+g['ast'],'PRA':lambda g:g['pts']+g['reb']+g['ast'],'STL':lambda g:g['stl'],'BLK':lambda g:g['blk'],'S+B':lambda g:g['stl']+g['blk']}
day=lambda d:datetime.strptime(d,'%Y%m%d')
P=defaultdict(list); T=defaultdict(list); games=[]
for g in G:
    et=datetime.strptime(g['start'],'%Y-%m-%dT%H:%MZ')-timedelta(hours=5 if g['date']>'20261101' else 4)
    h=[t for t in g['teams'] if t['ha']=='home'][0]; a=[t for t in g['teams'] if t['ha']=='away'][0]
    tm={}
    for t,o in((h,a),(a,h)): tm[t['ab']]=dict(gid=g['id'],date=g['date'],et=et.hour+et.minute/60,ab=t['ab'],opp=o['ab'],home=t is h,neutral=g['neutral'],pf=t['score'],pa=o['score'],ot=len(t['line'])>4,active={},dnp={})
    sp=(g.get('spread') or '').split(' ')
    fav,m=(sp[0],abs(float(sp[1]))) if len(sp)==2 and sp[1].lstrip('-+').replace('.','').isdigit() else (None,0)
    try: osp=float(g.get('openSpread'))
    except: osp=None
    for x in tm.values():
        x['spread']=-m if fav==x['ab'] else m; x['total']=g.get('total') or np.nan; x['ospread']=None if osp is None else (osp if x['home'] else -osp); x['refs']=g['refs']
    for b in g['box']:
        N=b['names']
        for pid,name,pos,st,dn,s in b['ath']:
            if dn or not s or not s[0].isdigit() or int(s[0])==0: tm[b['ab']]['dnp'][pid]=dn; continue
            v=dict(zip(N,s)); f=lambda k:[int(q) for q in v[k].split('-')]
            r=dict(pid=pid,name=name,pos=pos,st=st,min=int(v['MIN']),pts=int(v['PTS']),reb=int(v['REB']),ast=int(v['AST']),stl=int(v['STL']),blk=int(v['BLK']),tov=int(v['TO']),pf=int(v['PF']),fgm=f('FG')[0],fga=f('FG')[1],tpm=f('3PT')[0],tpa=f('3PT')[1],ftm=f('FT')[0],fta=f('FT')[1],oreb=int(v['OREB']),pm=int(v['+/-'].replace('+','')),date=g['date'],gid=g['id'],team=b['ab'],opp=tm[b['ab']]['opp'],home=tm[b['ab']]['home'],spread=tm[b['ab']]['spread'])
            tm[b['ab']]['active'][pid]=r
    games.append((g,tm))
    for x in tm.values(): T[x['ab']].append(x)
    for x in tm.values():
        for r in x['active'].values(): P[r['pid']].append(r)
slate=defaultdict(int)
for g,_ in games: slate[g['date']]+=1
rows=[]; stats=defaultdict(int); mkt=defaultdict(list) # (pid,m)-> list of (date,line,over)
dvs=defaultdict(list) # (team,posgroup,m)-> residuals vs line ; team-level overs
pend=[]; cur=None
def flush():
    for k,v in pend: k.append(v)
    pend.clear()
L=lambda c:1. if c else 0.
def med(a): return float(np.median(a))
for g,tm in games:
    if g['date']!=cur: flush(); cur=g['date']
    D=g['date']
    for t in tm.values():
        past=[x for x in T[t['ab']] if x['date']<D]; t['past']=past
        ids={}
        for x in past[-5:]:
            for p in x['active']: ids[p]=1
        av={}
        for p in ids:
            z=[r for r in P[p] if r['date']<D]
            if len(z)>=3: av[p]=dict(pts=np.mean([r['pts'] for r in z]),ast=np.mean([r['ast'] for r in z]),reb=np.mean([r['reb'] for r in z]),min=np.mean([r['min'] for r in z]))
        t['av']=av; act=set(t['active']); last=set(past[-1]['active']) if past else set()
        o1=sorted(av,key=lambda p:-av[p]['pts'])[:2]; t['top']=o1
        t['ast1']=max(av,key=lambda p:av[p]['ast'],default=None); t['reb1']=max(av,key=lambda p:av[p]['reb'],default=None)
        t['outs']=[p for p in av if p not in act]; t['fresh']=[p for p in t['outs'] if p in last]; t['backs']=[p for p in act if p in av and p not in last and av[p]['min']>=20]
        t['rest']=(day(D)-day(past[-1]['date'])).days if past else 9
        dts=[day(x['date']) for x in past]; t['g4']=sum((day(D)-q).days<=3 for q in dts)
        k=0
        for x in reversed(past):
            if x['home']==t['home']: k+=1
            else: break
        t['run']=k
        w=0
        for x in reversed(past):
            s=1 if x['pf']>x['pa'] else -1
            if w==0 or (w>0)==(s>0): w+=s
            else: break
        t['strk']=w; t['tot']=np.mean([x['pf']+x['pa'] for x in past]) if past else np.nan; t['allow']=np.mean([x['pa'] for x in past]) if past else np.nan; t['nblow']=abs(past[-1]['pf']-past[-1]['pa'])>=20 if past else False; t['lastL']=past[-1]['pf']<past[-1]['pa'] if past else False; t['lot']=past[-1]['ot'] if past else False
    seen=set()
    for pid,ty,ol,oo,ou,cl,co,cu,upd in g['props']:
        m=MK.get(ty)
        if not m or (pid,m) in seen: continue
        seen.add((pid,m)); t=next((x for x in tm.values() if pid in x['active']),None)
        if not t: stats['dnp']+=1; continue
        r=t['active'][pid]; o=tm[t['opp']]; f=Y[m]; y=f(r); do,du,ddo,ddu=dec(co),dec(cu),dec(oo),dec(ou)
        if not(do and du and ddo and ddu): stats['noprice']+=1; continue
        z=[q for q in reversed(P[pid]) if q['date']<D]; v=[f(q) for q in z]; fair=(1/do)/(1/do+1/du); ofair=(1/ddo)/(1/ddo+1/ddu)
        pg='G' if 'G' in r['pos'] else 'C' if 'C' in r['pos'] else 'F'
        mh=mkt[(pid,m)]
        if y!=cl: pend.append((mh,(D,cl,y>cl))); pend.append((mkt[('all',pid)],(D,cl,y>cl))); pend.append((dvs[(t['opp'],pg,m)],(y>cl)-fair)); pend.append((dvs[(t['opp'],'*',m)],(y>cl)-fair)); pend.append((dvs[(t['opp'],'*','*')],(y>cl)-fair)); pend.append((dvs[('T',t['ab'],'*')],(y>cl)-fair))
        if len(v)<5 or np.mean([q['min'] for q in z])<15 or y==cl: stats['thin' if y!=cl else 'push']+=1; continue
        s=np.mean(v); hr=lambda k:np.mean([x>cl for x in v[:k]]); mins=[q['min'] for q in z]; mS=np.mean(mins); m3=np.mean(mins[:3]); tot=lambda k,n=None:sum(q[k] for q in(z[:n] if n else z))
        fgaR=(tot('fga',5)/max(1,tot('min',5)))/max(1e-9,tot('fga')/tot('min')); fgS=tot('fgm')/max(1,tot('fga')); fg5=tot('fgm',5)/max(1,tot('fga',5)); tpS=tot('tpm')/max(1,tot('tpa')); tp5=tot('tpm',5)/max(1,tot('tpa',5)); tp5n=tot('tpa',5)
        missed=sum(x['date']>z[0]['date'] for x in t['past']); h2=[q for q in z if q['opp']==t['opp']]; pts=np.mean([q['pts'] for q in z]); mv=cl-ol; it=(t['total']-t['spread'])/2 if t['total']==t['total'] else np.nan
        mhr=[x[2] for x in mh]; ahr=[x[2] for x in mkt[('all',pid)]]; dp=dvs[(t['opp'],pg,m)]; da=dvs[(t['opp'],'*',m)]; dt=dvs[(t['opp'],'*','*')]; tt=dvs[('T',t['ab'],'*')]
        same=[p for p in t['top'] if p!=pid]; st5=np.mean([q['st'] for q in z]); ha=[q for q in z if q['home']==t['home']]
        x={
        'form:hot5':L(hr(5)>=.8),'form:cold5':L(hr(5)<=.2),'form:hot10':L(len(v)>=10 and hr(10)>=.7),'form:cold10':L(len(v)>=10 and hr(10)<=.3),'form:szn60':L(len(v)>=10 and hr(99)>=.6),'form:szn40':L(len(v)>=10 and hr(99)<=.4),
        'last:over':L(v[0]>cl),'last:2over':L(min(v[:2])>cl),'last:3over':L(min(v[:3])>cl),'last:2under':L(max(v[:2])<cl),'last:3under':L(max(v[:3])<cl),'last:big':L(v[0]>=cl*1.4),'last:bad':L(v[0]<=cl*.6),
        'avg:12%aboveLine':L(s>=cl*1.12),'avg:10%belowLine':L(s<=cl*.9),'avg:medianAbove':L(med(v)>cl),'avg:medianBelow':L(med(v)<cl),'avg:L3hot':L(np.mean(v[:3])>=1.25*max(s,.1)),'avg:L3cold':L(np.mean(v[:3])<=.75*s),'avg:steady':L(np.std(v)<=.35*max(s,.1)),'avg:streaky':L(np.std(v)>=.65*max(s,.1)),'avg:site60':L(len(ha)>=5 and np.mean([f(q)>cl for q in ha])>=.65),'avg:site40':L(len(ha)>=5 and np.mean([f(q)>cl for q in ha])<=.35),
        'min:up':L(m3-mS>=3),'min:down':L(m3-mS<=-3),'min:lastUp':L(mins[0]-mS>=6),'min:lastDown':L(mins[0]-mS<=-6),'min:33+':L(mS>=33),'min:28-33':L(28<=mS<33),'min:under24':L(mS<24),'min:newStarter':L(z[0]['st'] and st5<=.5),'min:lostStart':L(not z[0]['st'] and st5>=.5),'min:benchGuy':L(st5<=.2),
        'shot:more':L(fgaR>=1.1),'shot:less':L(fgaR<=.9),'shot:hot':L(fg5>=fgS+.06),'shot:cold':L(fg5<=fgS-.06),'shot:dueUp':L(fgaR>=1.03 and fg5<=fgS-.05),'shot:3hot':L(tp5n>=15 and tp5>=tpS+.08),'shot:3cold':L(tp5n>=15 and tp5<=tpS-.08),'shot:ftGuy':L(tot('fta')/len(z)>=5),'shot:3heavy':L(tot('tpa')/max(1,tot('fga'))>=.5),'shot:no3':L(tot('tpa')/max(1,tot('fga'))<=.2),'shot:lastFoulTrouble':L(z[0]['pf']>=5),'shot:foulProne':L(tot('pf')/len(z)>=3.2),
        'site:home':L(t['home']),'site:away':L(not t['home']),'site:trip3+':L(not t['home'] and t['run']>=2),'site:stand3+':L(t['home'] and t['run']>=2),'site:firstHome':L(t['home'] and t['run']==0),'site:firstAway':L(not t['home'] and t['run']==0),
        'rest:b2b':L(t['rest']==1),'rest:1day':L(t['rest']==2),'rest:2+days':L(t['rest']>=3),'rest:3in4':L(t['g4']>=2),'rest:oppB2B':L(o['rest']==1),'rest:oppFresh':L(o['rest']>=3),'rest:edge':L(t['rest']>o['rest']),'rest:behind':L(t['rest']<o['rest']),
        'time:early':L(t['et']<17),'time:late':L(t['et']>=22),'time:smallSlate':L(slate[D]<=5),'time:bigSlate':L(slate[D]>=11),'time:cup':L('Cup' in (g['note'] or '')),
        'spread:fav10+':L(t['spread']<=-9.5),'spread:fav4-9':L(-9.5<t['spread']<=-4),'spread:close':L(abs(t['spread'])<4),'spread:dog4-9':L(4<=t['spread']<9.5),'spread:dog10+':L(t['spread']>=9.5),'spread:movedFor':L(t['ospread'] is not None and t['spread']-t['ospread']<=-2),'spread:movedAgainst':L(t['ospread'] is not None and t['spread']-t['ospread']>=2),
        'total:high':L(t['total']>=235),'total:low':L(t['total']<=222),'total:teamHigh':L(it>=119),'total:teamLow':L(it<=110),
        'out:topScorer':L(bool(same) and any(p in t['outs'] for p in t['top'][:1] if p!=pid)),'out:aTop2':L(any(p in t['outs'] for p in same)),'out:freshTop2':L(any(p in t['fresh'] for p in same)),'out:passer':L(t['ast1']!=pid and t['ast1'] in t['outs']),'out:rebounder':L(t['reb1']!=pid and t['reb1'] in t['outs']),'out:2+rotation':L(sum(t['av'][p]['pts']>=8 for p in t['outs'] if p!=pid)>=2),'out:none':L(sum(t['av'][p]['min']>=18 for p in t['outs'])==0),'out:mateBack':L(any(p!=pid and t['av'][p]['pts']>=12 for p in t['backs'])),
        'opp:starOut':L(any(p in o['outs'] for p in o['top'])),'opp:freshStarOut':L(any(p in o['fresh'] for p in o['top'])),'opp:bigOut':L(o['reb1'] in o['outs']),'opp:full':L(sum(o['av'][p]['min']>=18 for p in o['outs'])==0),'opp:starBack':L(any(o['av'][p]['pts']>=18 for p in o['backs'])),
        'self:back2+missed':L(missed>=2),'self:back1missed':L(missed==1),
        'def:softPos':L(len(dp)>=12 and np.mean(dp)>=.06),'def:toughPos':L(len(dp)>=12 and np.mean(dp)<=-.06),'def:softStat':L(len(da)>=30 and np.mean(da)>=.04),'def:toughStat':L(len(da)>=30 and np.mean(da)<=-.04),'def:softAll':L(len(dt)>=100 and np.mean(dt)>=.03),'def:toughAll':L(len(dt)>=100 and np.mean(dt)<=-.03),'def:allows120':L(o['allow']>=119),'def:allows110':L(o['allow']<=110),'def:fastGames':L(o['tot']>=236),'def:slowGames':L(o['tot']<=224),
        'tm:oversHit':L(len(tt)>=100 and np.mean(tt)>=.03),'tm:undersHit':L(len(tt)>=100 and np.mean(tt)<=-.03),'tm:won3':L(t['strk']>=3),'tm:lost3':L(t['strk']<=-3),'tm:blowoutLast':L(t['nblow']),'tm:lostLast':L(t['lastL']),'tm:OTlast':L(t['lot']),
        'h2h:beat':L(len(h2)>0 and min(f(q) for q in h2)>cl),'h2h:lost':L(len(h2)>0 and max(f(q) for q in h2)<cl),'h2h:rematch10d':L(len(h2)>0 and (day(D)-day(h2[0]['date'])).days<=10),'h2h:first':L(not h2),
        'mkt:beatsLine':L(len(mhr)>=8 and np.mean(mhr)>=.625),'mkt:missesLine':L(len(mhr)>=8 and np.mean(mhr)<=.375),'mkt:beatsAll':L(len(ahr)>=40 and np.mean(ahr)>=.58),'mkt:missesAll':L(len(ahr)>=40 and np.mean(ahr)<=.40),'mkt:lineRaised':L(bool(mh) and cl>=mh[-1][1]*1.1 and cl-mh[-1][1]>=1),'mkt:lineCut':L(bool(mh) and cl<=mh[-1][1]*.9 and mh[-1][1]-cl>=1),
        'move:lineUp':L(mv>0),'move:lineDown':L(mv<0),'move:up2+':L(mv>=2),'move:down2+':L(mv<=-2),'move:priceToOver':L(mv==0 and fair-ofair>=.02),'move:priceToUnder':L(mv==0 and fair-ofair<=-.02),'price:favorite':L(fair>=.55),'price:underdog':L(fair<=.45),
        'who:star':L(pts>=22),'who:mid':L(13<=pts<22),'who:role':L(pts<13),'pos:G':L(pg=='G'),'pos:F':L(pg=='F'),'pos:C':L(pg=='C')}
        for q in MK.values(): x['m:'+q]=L(m==q)
        x['mg:points+']=L(m in('PTS','P+A','P+R','PRA')); x['mg:small']=L(m in('3PM','STL','BLK','AST','S+B'))
        wd=day(D).weekday()
        for i,q in enumerate('Mon Tue Wed Thu Fri Sat Sun'.split()): x['day:'+q]=L(wd==i)
        rows.append(dict(D=D,gid=g['id'],pid=pid,name=r['name'],team=t['ab'],opp=t['opp'],pos=pg,m=m,y=y,line=cl,do=do,du=du,fair=fair,oline=ol,oo=ddo,ou=ddu,ofair=ofair,over=y>cl,refs='|'.join(t['refs']),upd=upd,start=g['start'],x=x))
flush()
R=pd.DataFrame(rows); X=pd.DataFrame(list(R.pop('x'))).astype('uint8'); R.to_pickle(f'd/R{TAG}.pkl'); X.to_pickle(f'd/X{TAG}.pkl'); print(len(R),X.shape,dict(stats))
