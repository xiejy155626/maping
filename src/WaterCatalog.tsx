import type {TracePlan} from './upstream';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import L from 'leaflet';
import {json,fmt,type FC,type Preset} from './data';
import {prepareSearch,searchPrepared,searchPresets,type SearchItem,type WaterItem,type WaterSelection} from './waterSearch';
interface Props{map:L.Map|null;presets:Preset[];selected:WaterSelection|null;onSelect:(water:WaterSelection|null)=>void;onPreset:(preset:Preset)=>void;comparison?:boolean;target?:string}
export function WaterSearch({map,presets,selected,onSelect,onPreset,comparison=false,target}:Props){
 const [items,setItems]=useState<SearchItem[]>([]),[counts,setCounts]=useState({lake:0,river:0}),[q,setQ]=useState(''),[kind,setKind]=useState('all'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[more,setMore]=useState<WaterItem[]>([]);
 const request=useRef<AbortController|null>(null),sequence=useRef(0),lastSearch=useRef(0),onlineCache=useRef(new Map<string,WaterItem[]>());
 useEffect(()=>{let active=true;json<{items:SearchItem[];counts:{lake:number;river:number}}>('data/water/search.json').then(g=>{if(active){setItems(g.items);setCounts(g.counts);}}).catch(()=>setMessage('水体目录加载失败，请刷新重试。'));return()=>{active=false;request.current?.abort();};},[]);
 const prepared=useMemo(()=>prepareSearch(items),[items]);const results=useMemo(()=>searchPrepared(prepared,q,kind),[prepared,q,kind]);const localPresets=useMemo(()=>searchPresets(presets,q),[presets,q]);const comparePresets=localPresets.length?localPresets:presets;const verifiedLakes=useMemo(()=>items.filter(item=>item.kind==='lake'&&item.inflow_names.length).length,[items]);
 async function choose(item:SearchItem){
  const id=++sequence.current;setBusy(true);setMessage('');
  try{
   const water=item.file?await json<WaterSelection>(item.file):{
    item:item as WaterItem,
    geometry:{type:'FeatureCollection' as const,features:[{type:'Feature' as const,geometry:{type:'Point' as const,coordinates:item.coordinates},properties:{name:item.name,role:'unverified_search_location'}}]},
    inflows:{type:'FeatureCollection' as const,features:[]},
    inflow_evidence:[]
   };
   if(water.item.trace_file){
    const trace=await json<FC>(water.item.trace_file);
    water.trace_geometry=trace;
    water.geometry=trace;
   }
   if(water.item.network_file){
    water.trace_network=await json<FC>(water.item.network_file);
   }
   if(id!==sequence.current)return;
   onSelect(water);
   if(map){
    const bounds=L.geoJSON(water.trace_geometry??water.geometry).getBounds();
    if(bounds.isValid())map.fitBounds(bounds,{padding:[35,35],maxZoom:item.kind==='location'?10:11,animate:!matchMedia('(prefers-reduced-motion: reduce)').matches});
   }
   setMessage(item.kind==='location'?'此结果只定位，未取得湖岸、河线或集水区。':'已定位水体；右侧点击“溯水而上”开始。手机请展开底部结果。');
  }catch{
   setMessage('水体几何加载失败，请重试或选择其他条目。');
  }finally{
   if(id===sequence.current)setBusy(false);
  }
 }
 async function online(){if(q.trim().length<2){setMessage('请输入至少两个字符。');return;}const key=q.trim().toLowerCase();if(onlineCache.current.has(key)){setMore(onlineCache.current.get(key)!);return;}if(Date.now()-lastSearch.current<2000){setMessage('请稍后再查，避免密集调用。');return;}lastSearch.current=Date.now();request.current?.abort();const abort=new AbortController();request.current=abort;const id=++sequence.current;setBusy(true);setMessage('正在联网查找名称；查询结果仅供定位…');const timer=setTimeout(()=>abort.abort(),15000);
  try{const url=new URL('https://photon.komoot.io/api/');url.searchParams.set('q',q.trim().slice(0,100));url.searchParams.set('limit','8');url.searchParams.append('osm_tag','waterway:river');url.searchParams.append('osm_tag','natural:water');const r=await fetch(url,{signal:abort.signal,mode:'cors'});if(!r.ok)throw Error(String(r.status));const g=await r.json();if(g.type!=='FeatureCollection'||!Array.isArray(g.features))throw Error('invalid');const values:WaterItem[]=g.features.filter((f:any)=>f.geometry?.type==='Point'&&f.geometry.coordinates?.length>=2&&f.geometry.coordinates.every((n:unknown)=>typeof n==='number'&&Number.isFinite(n))&&Math.abs(f.geometry.coordinates[0])<=180&&Math.abs(f.geometry.coordinates[1])<=90&&['waterway','natural','water'].includes(f.properties?.osm_key)).map((f:any)=>({id:`location-${f.properties.osm_type}-${f.properties.osm_id}`,kind:'location',name:f.properties.name||q.trim(),original_name:f.properties.name||q.trim(),names:[],coordinates:f.geometry.coordinates,area_km2:null,source:'Photon / OpenStreetMap contributors（仅名称定位）',source_url:'https://www.openstreetmap.org/copyright',fetched_at:new Date().toISOString(),inflow_names:[]}));if(id!==sequence.current)return;onlineCache.current.set(key,values);setMore(values);setMessage(values.length?'联网结果只包含位置，不会自动当成流域出口或湖泊边界。':'未找到匹配水体，请加国家/地区名称或使用本地目录。');}
  catch{if(id===sequence.current)setMessage('联网搜索不可用或超时。本地目录仍可搜索；不使用公共代理。');}finally{clearTimeout(timer);if(id===sequence.current)setBusy(false);}}
 return <section className="water-search" aria-label="河流湖泊名称搜索"><h2>搜索河流与湖泊</h2><form onSubmit={e=>{e.preventDefault();setMessage(comparison?(localPresets.length?`找到 ${localPresets.length} 个匹配的集水区分析出口。`:'当前名称没有对应的集水区分析出口；已保留全部可用出口供选择。'):results.length||localPresets.length?`找到本地匹配，选择条目定位。`:'本地未匹配，可尝试联网查找更多。');}}><label className="sr-only" htmlFor="water-query">水体名称</label><div className="search-row"><input id="water-query" value={q} onChange={e=>{sequence.current++;request.current?.abort();setBusy(false);setQ(e.target.value);setMore([]);setMessage('');}} placeholder={comparison?'查找集水区出口名称':'河流 / 湖泊，中英文名称'} maxLength={100} autoComplete="off"/><button type="submit">搜索</button></div>{!comparison&&<label className="water-kind">水体类型<select aria-label="水体类型" value={kind} onChange={e=>setKind(e.target.value)}><option value="all">河流与湖泊</option><option value="river">河流</option><option value="lake">有补给的湖泊</option></select></label>}</form><p className="fine">可搜索 {counts.river} 条命名河流、{verifiedLakes} 个有核验入湖河流的湖泊；无补给证据的湖泊不列出。</p>
 {!q&&<p className="fine">输入河流或湖泊名称开始探索。</p>}{comparison&&<p className="fine">正在选择 {target} 点。A/B 比较使用有集水区分析数据的出口；普通河线与湖面请在单点模式浏览。</p>}
 <div className="water-results">{comparison&&<div className="compare-preset-picker"><p className="fine">选择当前 {target} 点的集水区分析出口</p>{q&&!localPresets.length&&<p className="compare-fallback" role="status">“{q}”暂无可计算集水区。A/B 仅支持下列 {presets.length} 个已核验出口；清空关键词即可查看全部。</p>}{comparePresets.map(p=><button className="water-result" key={p.id} onClick={()=>{sequence.current++;onSelect(null);onPreset(p);}}><span>{p.name}</span><small>{p.region} · 已有集水区面积与河网分析</small></button>)}</div>}{!comparison&&results.map(item=><button className="water-result" key={item.id} disabled={busy} aria-pressed={selected?.item.id===item.id} onClick={()=>choose(item)}><span>{item.name}<i>{item.kind==='lake'?'湖泊':'河流'}</i></span><small>{item.original_name} · {item.coordinates[1].toFixed(2)}°, {item.coordinates[0].toFixed(2)}°{item.inflow_names.length?' · 有核验入湖河流':''}</small></button>)}</div>
 {!comparison&&!!q&&items.length>0&&!results.length&&!localPresets.length&&<p className="fine">本地未找到；可试英文名称或联网扩展。</p>}
 {!!q&&!comparison&&<button className="online-water" onClick={online} disabled={busy}>联网查找更多（仅定位）</button>}{!comparison&&more.map(item=><button key={item.id} className="water-result" onClick={()=>choose(item)} disabled={busy}>{item.name}<small>OSM 名称定位 · 尚无分析几何</small></button>)}{(message||busy)&&<p className="search-status" role="status">{busy?'正在加载…':message}</p>}
 </section>;
}
export function WaterDetails({water,onClose,onGeo,onPng,plan,traceChosen,onDirection,onTrace}:{water:WaterSelection;onClose:()=>void;onGeo:()=>void;onPng:()=>void;plan:TracePlan|null;traceChosen:boolean;onDirection:(reverse:boolean)=>void;onTrace:()=>void}){const p=water.item;return <section className="water-details"><span className="eyebrow">{p.kind==='lake'?'湖泊资料':p.kind==='river'?'河流名称与线资料':'在线名称定位'}</span><h2>{p.name}</h2><p className="region">{p.original_name}</p><a href="#location-reference" className="admin-jump">查看地理位置参照 ↓</a>{p.kind==='lake'&&p.area_km2!==null&&<div className="area-block"><span>概化边界计算的湖面面积</span><strong>{fmt(Math.round(p.area_km2))}</strong><span className="unit">km² · 不是集水区面积</span></div>}<p className="result-note">{p.kind==='lake'?'湖岸来自真实公开矢量，但已按 1:1,000 万比例尺概化；面积为该边界的等积投影计算值，可能与实测或统计湖面面积有差异。':p.kind==='river'?'基础线来自公开数据中的该名称河段；若已缓存上游河网，会同时以青色虚线显示支流环境。支流按 Strahler 级别揭示，顺序不等于已核实的完整水流拓扑。':'此结果只提供搜索位置，不具备已核验湖岸、面积、入湖河流或流域范围。'}</p>
 {p.kind==='river'&&plan&&<section className="river-trace-entry"><h3>沿这条河溯水而上</h3><p>{plan.verified?'已依据独立河口位置资料选择下游端。':'该数据没有可靠流向字段，请选择哪一端是下游端。'}</p><p className="fine">当前起点 {plan.start[1].toFixed(2)}°, {plan.start[0].toFixed(2)}° → 上游端 {plan.end[1].toFixed(2)}°, {plan.end[0].toFixed(2)}° · 河线约 {Math.round(plan.lengthKm)} km</p>{!plan.verified&&!traceChosen&&<><button onClick={()=>onDirection(false)}>以甲端为下游</button><button onClick={()=>onDirection(true)}>以乙端为下游</button></>}<button onClick={onTrace}>{plan.verified||traceChosen?'播放 / 重播回溯':'选择下游端后播放'}</button><small>{p.trace_components?.length?`由公开数据中的“${p.trace_components.map(component=>component.name).join('、')}”河段按名称和端点关系组合；`:''}按概化河线从下游端展开到上游端，保留公开数据中的 {plan.gaps} 处制图断口。{water.trace_network?.features.length?`同时按 Strahler 级别叠加已缓存的 ${water.trace_network.features.length} 个上游河网支流片段，虚线表示支流环境，不表示已经核实的连通顺序。`:''}{plan.disconnected>0?`另有 ${plan.disconnected} 个不相连片段保留为灰色背景。`:''}终点是数据中的上游端，不等同于实地源头，动画速度也不代表流速。</small>{plan.source&&<a className="fine" href={plan.source} target="_blank" rel="noreferrer">下游端位置依据</a>}</section>}
 {p.kind==='lake'&&<section className="river-trace-entry"><h3>查看湖泊补给</h3><p>完整湖面保持显示，点击后展开已核验入湖河流。</p><button onClick={onTrace}>上溯入湖补给 ▷</button>{!water.inflows.features.length&&<small>尚未收录已核验补给河流；不代表这个湖没有河流补给。</small>}</section>}
 <dl className="facts"><div><dt>定位坐标</dt><dd>{p.coordinates[1].toFixed(4)}°, {p.coordinates[0].toFixed(4)}°<small>纬度 / 经度 · WGS84</small></dd></div><div><dt>数据来源</dt><dd>{p.source}</dd></div><div><dt>获取日期</dt><dd>{p.fetched_at.slice(0,10)}</dd></div></dl>
 {p.kind==='lake'&&<div className="lake-inflows"><h3>已核验入湖河流</h3>{water.inflow_evidence.length?<><p className="fine">仅展示有独立来源支持的示范河流，不是完整入湖支流清单；未编造流量、流速或贡献比例。</p>{water.inflow_evidence.map(e=><div className="inflow-evidence" key={e.name}><strong>{e.name}</strong><a href={e.url} target="_blank" rel="noreferrer">查看流向依据</a><small>概化河线与湖岸最短间距 {fmt(e.shoreline_gap_m??0)} m；不人工补线。</small></div>)}<label className="fine">入湖河流以橙色显示。湖面水量还受降水、蒸发与地下水等影响，河线不是全部水源。</label></>:<p className="fine">尚未核实补给河流，因此不把它作为“可上溯湖泊”展示。</p>}</div>}
 <div className="export-actions"><button onClick={onGeo}>导出水体 GeoJSON</button><button onClick={onPng}>导出地图 PNG</button></div><a href={p.source_url} target="_blank" rel="noreferrer" className="fine">查看水体数据来源</a><button className="return-preset" onClick={onClose}>返回搜索与集水区分析</button></section>;}
