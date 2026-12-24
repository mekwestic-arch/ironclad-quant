import gzip,json
from collections import defaultdict,Counter
NM={'Points':'Total Points','Rebounds':'Total Rebounds','Assists':'Total Assists','3-Point Field Goals':'Total 3-Point Field Goals','Points and Rebounds':'Total Points and Rebounds','Points and Assists':'Total Points and Assists','Assists and Rebounds':'Total Assists and Rebounds','Points, Rebounds, and Assists':'Total Points, Rebounds, and Assists','Steals':'Total Steals','Blocks':'Total Blocks','Steals and Blocks':'Total Steals and Blocks'}
def dec(a):
    if a is None: return None
    s=str(a).upper().replace('+','')
    if s=='EVEN': return 2.
    try: x=float(s)
    except: return None
    return None if abs(x)<100 else 1+x/100 if x>0 else 1+100/-x
G=[json.loads(l) for l in gzip.open('d/old.jsonl.gz')]; out=defaultdict(list); st=Counter()
for g in G:
    d=defaultdict(lambda:[None,None])
    for p in g['props']:
        if p[1] not in NM or not(p[4] or p[5]): continue
        d[(p[0],p[1],p[2])][0 if p[4] else 1]=p
    best={}
    for (pid,t,L),(o,u) in d.items():
        if not o or not u: st['half']+=1; continue
        a,b=dec(o[3]),dec(u[3])
        if not a or not b: st['price']+=1; continue
        v=1/a+1/b
        if not 1.0<v<1.16 or L%1!=.5: st['vig']+=1; continue
        q=abs(1/a/v-.5); k=(pid,t)
        if k in best: st['multi']+=1
        if k not in best or q<best[k][0]:
            ok=o[6] is not None and o[6]==u[6] and dec(o[7]) and dec(u[7]) and 1.0<1/dec(o[7])+1/dec(u[7])<1.16
            op=(o[6],o[7],u[7]) if ok else (L,o[3],u[3]); st['open ok' if ok else 'no open']+=1
            best[k]=(q,[pid,NM[t],op[0],op[1],op[2],L,o[3],u[3],o[8]])
    g['props']=[v[1] for v in best.values()]
    y=int(g['date'][:4])-(int(g['date'][4:6])<8); out[y].append(g)
print(st)
for y,a in out.items():
    a.sort(key=lambda g:(g['date'],g['id'])); gzip.open(f'd/s{y}.jsonl.gz','wt').write('\n'.join(json.dumps(g) for g in a)); print(y,len(a),sum(len(g['props']) for g in a))
