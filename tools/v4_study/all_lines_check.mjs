import fs from 'node:fs'; import {openLab,runIdea,verdict} from '/home/claude/v4/engine/core/lab.mjs'; import {FLAG} from '/home/claude/v4/engine/core/record.mjs';
const L=openLab(JSON.parse(fs.readFileSync('/home/claude/v4/data/site/lab.json'))); const c=L.cols;
const show=(t,r)=>console.log(t.padEnd(44),`n ${r.n} hit ${(100*r.hits/r.n).toFixed(1)} implied ${(100*r.exp/r.n).toFixed(1)} z ${r.z.toFixed(2)} halves ${r.halves.map(h=>(100*(h.hits-h.exp)/h.n).toFixed(1)).join(' / ')}`);
console.time('one idea'); runIdea(L,{stats:['PTS'],rank:[24,30]}); console.timeEnd('one idea');
for(const s of [['PTS'],['REB'],['AST'],['3PM'],['P+A'],['P+R']]) for(const r of [[1,7],[8,18],[19,23],[24,30]]) show(`${s} rank ${r}`,runIdea(L,{stats:s,rank:r}));
// split by price source by hand
const split=(s,lo,hi,kal,his)=>{let n=0,h=0,e=0,v=0;for(let i=0;i<L.n;i++){if(c.stat[i]!==s||c.rank[i]<lo||c.rank[i]>hi)continue;const f=c.flags[i];if(!!(f&FLAG.kal)!==kal)continue;if(his&&!(f&FLAG.his))continue;const p=c.p[i]/1000,k=Math.floor(c.line[i]/2)+1;n++;h+=c.val[i]>=k?1:0;e+=p;v+=p*(1-p)}return `n ${n} hit ${(100*h/n).toFixed(1)} implied ${(100*e/n).toFixed(1)} z ${((h-e)/Math.sqrt(v)).toFixed(2)}`};
for(const [nm,s] of [['PTS',0],['REB',1],['AST',2]]) for(const his of [false,true]) console.log(nm,his?'his kinds, real lines':'all','| Kalshi soft',split(s,24,30,true,his),'| Kalshi tough',split(s,1,7,true,his),'| DK soft',split(s,24,30,false,his));
console.log(verdict(runIdea(L,{stats:['PTS'],pos:'F',rank:[24,30]})).t);
