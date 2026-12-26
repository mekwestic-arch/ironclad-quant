"""Past seasons -> the same daily files the site's engine reads (box scores, spreads, closing and opening lines). Shot spots aren't in this archive, so those stay zero."""
import gzip,json,re,pandas as pd
from collections import defaultdict
AL={'GS':'GSW','NO':'NOP','NY':'NYK','SA':'SAS','UTAH':'UTA','WSH':'WAS','PHO':'PHX','BRK':'BKN','CHO':'CHA'}; ab=lambda a:AL.get(a.upper(),a.upper()); am=lambda d:None if d!=d or d<=1.001 else int(round((d-1)*100)) if d>=2 else int(round(-100/(d-1)))
def spread(s,h,a):
    m=re.match(r'^([A-Z]+)\s+([+-]?\d+(?:\.\d+)?)$',str(s or ''),re.I)
    if not m: return 0 if re.match(r'^(even|pk|pick)',str(s or ''),re.I) else None
    t=ab(m[1]); v=float(m[2]); return v if t==h else -v if t==a else None
for y in (2023,2024,2025):
    R=pd.read_pickle(f'/home/claude/combo/d/R{y}.pkl'); P=defaultdict(list)
    for r in R.itertuples(): P[str(r.gid)].append([int(r.pid),r.m,r.oline if r.oline==r.oline else None,am(r.oo),am(r.ou),r.line,am(r.do),am(r.du)])
    days={}; n=0
    for l in gzip.open(f'/home/claude/combo/d/s{y}.jsonl.gz'):
        g=json.loads(l); H=[t for t in g['teams'] if t['ha']=='home'][0]; A=[t for t in g['teams'] if t['ha']=='away'][0]; h,a=ab(H['ab']),ab(A['ab']); d=days.setdefault(g['date'],dict(v=1,date=g['date'],games=[],names={})); box=[]; dnp=[]
        for b in g['box']:
            side=0 if ab(b['ab'])==h else 1; N=b['names']
            for pid,name,pos,st,why,s in b['ath']:
                d['names'][pid]=[name,pos,'']
                if why or not s or not s[0].isdigit() or int(s[0])==0: dnp.append([int(pid),side,str(why or 'DNP')[:60]]); continue
                v=dict(zip(N,s)); two=lambda k:[int(x) for x in v[k].split('-')]; i=lambda k:int(str(v.get(k) or 0).replace('+','') or 0); fg,tp,ft=two('FG'),two('3PT'),two('FT')
                box.append([int(pid),side,int(bool(st)),i('MIN'),i('PTS'),i('REB'),i('AST'),tp[0],i('STL'),i('BLK'),i('TO'),fg[0],fg[1],tp[1],ft[0],ft[1],i('OREB'),i('PF'),i('+/-')]+[0]*15)
        t=g.get('total'); d['games'].append(dict(id=str(g['id']),start=g['start'],home=h,away=a,neutral=bool(g.get('neutral')),score=[H['score'],A['score']],spread=spread(g.get('spread'),h,a),total=float(t) if t else None,box=box,dnp=dnp,props=P.get(str(g['id']),[]))); n+=1
    out=[days[k] for k in sorted(days)]; json.dump(out,gzip.open(f'/home/claude/llm/nba/past/{y}.json.gz','wt')); print(y,len(out),'days',n,'games',sum(len(g['props']) for d in out for g in d['games']),'lines; no spread',sum(g['spread'] is None for d in out for g in d['games']),'no total',sum(g['total'] is None for d in out for g in d['games']))
