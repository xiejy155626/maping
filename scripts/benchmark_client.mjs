import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
import {prepareSearch,searchPrepared,normalizeName} from '../src/waterSearch.ts';
// Baseline: the previous per-keystroke normalization and full-name scan.
function before(items,query,kind='all',limit=12){const q=normalizeName(query.slice(0,100));if(!q)return [];return items.filter(i=>kind==='all'||i.kind===kind).map(item=>{let score=0;for(const name of [item.name,item.original_name,...item.names]){const n=normalizeName(name);score=Math.max(score,n===q?3:n.startsWith(q)?2:n.includes(q)?1:0);}return {item,score};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.item.inflow_names.length-a.item.inflow_names.length).slice(0,limit).map(x=>x.item);}
const full=JSON.parse(fs.readFileSync(new URL('../public/data/water/index.json',import.meta.url),'utf8')).items;
const lean=JSON.parse(fs.readFileSync(new URL('../public/data/water/search.json',import.meta.url),'utf8')).items;
const queries=['汉江','日内瓦','Nile','Rhine','亚马孙','Victoria','Lake','河','Baikal','未知河流'];
const t0=performance.now(),index=prepareSearch(lean),prep=performance.now()-t0;
for(const q of queries){const a=before(full,q).map(i=>i.id),b=searchPrepared(index,q).map(i=>i.id);if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Search ranking changed: '+q);}
let start=performance.now();for(let i=0;i<50;i++)before(full,queries[i%queries.length]);const previous=performance.now()-start;
start=performance.now();for(let i=0;i<50;i++)searchPrepared(index,queries[i%queries.length]);const now=performance.now()-start;
const report={queries:50,preparation_ms:+prep.toFixed(2),before_ms:+previous.toFixed(2),after_ms:+now.toFixed(2),speedup:+(previous/now).toFixed(1),note:'Node local CPU benchmark, same catalog and result rankings; not an end-to-end internet load-time claim.'};
fs.writeFileSync(new URL('../data/search-benchmark.json',import.meta.url),JSON.stringify(report,null,2));console.log(report);
