import fs from 'node:fs'; import {listDays,readJson} from '/home/claude/v4/engine/jobs/net.mjs'; import {buildSeason,posOf,before} from '/home/claude/v4/engine/core/season.mjs'; import {ratings} from '/home/claude/v4/engine/core/ratings.mjs'; import {styleModel,styleScore} from '/home/claude/v4/engine/core/style.mjs'; import {statOf,B} from '/home/claude/v4/engine/core/espn.mjs'; import {dayGap} from '/home/claude/v4/engine/core/util.mjs';
const dir='/home/claude/v4/data/season/2026'; const days=listDays(dir).map(d=>readJson(`${dir}/${d}.json`)); const S=buildSeason(days,readJson('/home/claude/v4/data/site/rosters.json'));
const out=[]; const G=new Map(S.games.map(g=>[g.id,g]));
const cl=new Map(); S.games.forEach(g=>g.props.forEach(p=>cl.set(g.id+'|'+p[0]+'|'+p[1],p)));
for(const d of days){ const D=d.date; const R=ratings(S,D); if(!R) continue; const M=styleModel(S,D);
  const tgs=S.games.filter(g=>g.d===D);
  for(const g of tgs) for(const side of [0,1]){ const t=side?g.away:g.home,o=side?g.home:g.away; const past=before(S.byTeam.get(t),D); if(past.length<5) continue; const lastIds=new Set(past.slice(-4).map(x=>x.gid)); 
    const seen=new Map(); before(S.rows,D).filter(r=>r.t===t&&lastIds.has(r.gid)).forEach(r=>seen.set(r.pid,r));
    const act=new Set(g.box.filter(x=>x[1]===side).map(x=>x[0])); const outs=[...seen.values()].filter(r=>!act.has(r.pid)&&r.u&&r.u.min>=15&&S.byPlayer.get(r.pid).filter(q=>q.d<D).at(-1).t===t);
    const recentOutGames=(pid)=>{const l=[...lastIds];return l.filter(id=>!S.byPlayer.get(pid).some(q=>q.gid===id)).length};
    const pastO=before(S.byTeam.get(o),D); const spread=g.spread==null?null:side?-g.spread:g.spread; const tt=g.total&&spread!=null?g.total/2-spread/2:null;
    const T=R.teams[t],O=R.teams[o];
    for(const r of S.rows.filter(r=>r.gid===g.id&&r.t===t&&r.u&&r.u.min>=14)){ const p=posOf(S,r.pid); const sc=M&&r.sh?styleScore(M,r.pid,r.sh,o):null;
      const zs=r.sh?[0,1,2,3,4].map(k=>r.sh[k]*(k<3?2:3)*[.66,.44,.41,.38,.355][k]):null; const zt=zs?zs.reduce((a,b)=>a+b,0):0; const zm=zs&&zt?zs.reduce((s,v,k)=>s+v/zt*(O.zone[k].per/R.lg.zone[k].per-1),0):null; const zfg=zs&&zt?zs.reduce((s,v,k)=>s+v/zt*(O.zone[k].fg/R.lg.zone[k].fg-1),0):null;
      const om=outs.filter(q=>q.pid!==r.pid).reduce((s,q)=>s+q.u.min*recentShare(q.pid),0), op=outs.filter(q=>q.pid!==r.pid).reduce((s,q)=>s+q.u.PTS*recentShare(q.pid),0), oa=outs.filter(q=>q.pid!==r.pid).reduce((s,q)=>s+q.u.AST*recentShare(q.pid),0), orb=outs.filter(q=>q.pid!==r.pid).reduce((s,q)=>s+q.u.REB*recentShare(q.pid),0);
      function recentShare(pid){return 1-recentOutGames(pid)/lastIds.size}
      for(const s of ['PTS','REB','AST','3PM']){ const c=cl.get(g.id+'|'+r.pid+'|'+s); out.push([D,g.id,r.pid,p,s,statOf(r.x,s),r.u[s].toFixed(2),r.u.min.toFixed(1),r.x[B.min],(O.pos[p][s].v-1).toFixed(4),sc&&s!=='3PM'?sc[s].toFixed(4):'',(O.def/R.lg.rtg-1).toFixed(4),(O.pace/R.lg.pace-1).toFixed(4),(T.pace/R.lg.pace-1).toFixed(4),tt==null?'':(tt/T.pf-1).toFixed(4),tt==null?'':(tt/R.lg.ppg-1).toFixed(4),g.total||'',spread??'',r.h?1:0,Math.min(5,dayGap(D,past.at(-1).d)),om.toFixed(1),op.toFixed(1),oa.toFixed(1),orb.toFixed(1),zm==null?'':zm.toFixed(4),zfg==null?'':zfg.toFixed(4),c?c[5]:'',c?c[6]:'',c?c[7]:'',O.pos[p][s].rk].join(',')); } } } }
fs.writeFileSync('/tmp/feat.csv','D,gid,pid,p,s,y,u,um,min,pos,sty,def,opace,tpace,tt,ttl,total,spread,home,rest,om,op,oa,orb,zm,zfg,line,over,under,rk\n'+out.join('\n')); console.log(out.length);
