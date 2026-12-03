import React,{useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import {labelInView,intersectsBounds} from './mapLabels';
import {json,type FC} from './data';
export interface Region{id:string;name:string;original_name:string;country:string;code:string;type:string;color:string;label:[number,number]}
interface Item{regions:string[];minor_contacts?:string[];excluded_china:boolean;scope:string;network_regions?:string[];china_source_status?:string}
export interface AdminIndex{regions:Record<string,Region>;items:Record<string,Item>;han_reference:{mainstem:string[];basin:string[];source:string;note:string};source:string;source_url:string;fetched_at:string;method:string}
interface TileCatalog{overview:string;tiles:{file:string;bounds:number[]}[]}
export function AdminBase({map,active,onData}:{map:L.Map|null;active:boolean;onData:(g:FC)=>void}){
 const [status,setStatus]=useState(''),activeRef=useRef(active),refreshRef=useRef<()=>void>(()=>{});activeRef.current=active;
 useEffect(()=>{if(!map)return;let alive=true,sequence=0;const cache=new Map<string,{layer:L.GeoJSON;data:FC}>(),shown=new Set<string>(),labels=L.layerGroup().addTo(map);
 if(!map.getPane('adminBase')){map.createPane('adminBase');map.getPane('adminBase')!.style.zIndex='220';}const pane=map.getPane('adminBase')!;pane.style.display=activeRef.current?'':'none';
 function paintLabels(features:FC['features']){labels.clearLayers();if(map!.getZoom()<4)return;const bounds=map!.getBounds(),view=[bounds.getWest(),bounds.getSouth(),bounds.getEast(),bounds.getNorth()],occupied:L.Point[]=[],seen=new Set<string>();
 for(const f of features){const p=f.properties as Region;if(!p?.id||seen.has(p.id))continue;const position=labelInView(f,view);if(!position)continue;const xy=map!.latLngToContainerPoint([position[1],position[0]]);if(occupied.some(q=>Math.abs(q.x-xy.x)<100&&Math.abs(q.y-xy.y)<28))continue;seen.add(p.id);occupied.push(xy);const el=document.createElement('span');el.textContent=p.name;L.marker([position[1],position[0]],{pane:'adminBase',icon:L.divIcon({className:'admin-label',html:el,iconSize:[130,22],iconAnchor:[65,11]}),interactive:false,keyboard:false}).addTo(labels);if(occupied.length>=50)break;}}
 async function refresh(){const revision=++sequence;if(!activeRef.current){pane.style.display='none';return;}pane.style.display='';try{const catalog=await json<TileCatalog>('data/admin1/view/tiles.json');if(!alive||revision!==sequence)return;const bounds=map!.getBounds(),view=[bounds.getWest(),bounds.getSouth(),bounds.getEast(),bounds.getNorth()];const files=map!.getZoom()<4?[catalog.overview]:catalog.tiles.filter(t=>intersectsBounds(t.bounds,view)).map(t=>t.file);const missing=files.filter(f=>!cache.has(f));setStatus(missing.length?'正在载入当前视野的行政区…':'');
 function reveal(){if(!alive||revision!==sequence||!activeRef.current)return;const features:FC['features']=[];for(const file of files){const tile=cache.get(file);if(!tile)continue;if(!shown.has(file)){tile.layer.addTo(map!);shown.add(file);}features.push(...tile.data.features);}paintLabels(features);onData({type:'FeatureCollection',features});}
 // Display cached and newly completed tiles immediately, rather than waiting for the slowest tile.
 reveal();let completed=files.length-missing.length,failed=0;
 for(let i=0;i<missing.length;i+=4){await Promise.all(missing.slice(i,i+4).map(async file=>{try{let timer:ReturnType<typeof setTimeout>|undefined;const data=await Promise.race([json<FC>(file),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),8000);})]).finally(()=>clearTimeout(timer));if(!alive)return;await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));if(!alive)return;const layer=L.geoJSON(data,{pane:'adminBase',style:f=>f?.properties?.role==='internal-adm1-only'?{color:'#fff6e5',weight:.9,opacity:.82,fill:false}:{color:'#fff1d1',weight:1,opacity:.9,fillColor:f?.properties?.color??'#e4e3ca',fillOpacity:.1},onEachFeature:(f,l)=>{const p=f.properties as Region;if(p?.id&&file!==catalog.overview)l.bindTooltip(`${p.name} · ${p.country}`,{sticky:true});}});cache.set(file,{layer,data});completed++;reveal();if(alive&&revision===sequence)setStatus(completed<files.length?`已显示 ${completed}/${files.length} 个行政分块，正在补充…`:'');}catch{failed++;}}));if(!alive||revision!==sequence||!activeRef.current)return;}
 if(!alive||revision!==sequence||!activeRef.current)return;for(const file of shown)if(!files.includes(file)){cache.get(file)?.layer.remove();shown.delete(file);}reveal();setStatus(failed?'部分行政分块未加载成功，已显示可用部分；移动地图或重新切换可重试。':'');
 for(const file of cache.keys()){if(cache.size<=32)break;if(!shown.has(file)){cache.get(file)!.layer.remove();cache.delete(file);}}
 }catch{if(alive&&revision===sequence)setStatus('行政区底图加载失败，可切回卫星地图；水文数据仍可用。');}}
 refreshRef.current=()=>{void refresh();};map.on('moveend',refreshRef.current);if(activeRef.current)void refresh();return()=>{alive=false;sequence++;map.off('moveend',refreshRef.current);for(const tile of cache.values())tile.layer.remove();labels.remove();refreshRef.current=()=>{};};},[map,onData]);
 useEffect(()=>{refreshRef.current();},[active]);
 useEffect(()=>{
  if(!map)return;
  let alive=true;
  const group=L.layerGroup().addTo(map),labels=L.layerGroup().addTo(map);
  let features:FC['features']=[];
  let loaded=false,loading=false;
  let loadedLayer:L.GeoJSON|null=null;
  const chinaBounds=L.latLngBounds([3.3,73.4],[53.7,135.2]);
  if(!map.getPane('chinaAdmin')){map.createPane('chinaAdmin');map.getPane('chinaAdmin')!.style.zIndex='230';}
  function paintLabels(features:FC['features']){
   labels.clearLayers();
   if(!active||map!.getZoom()<4||!map!.getBounds().intersects(chinaBounds))return;
   const bounds=map!.getBounds(),occupied:L.Point[]=[];
   for(const feature of features){
    const region=feature.properties as Region;
    if(!region?.id)continue;
    const position=labelInView(feature,[bounds.getWest(),bounds.getSouth(),bounds.getEast(),bounds.getNorth()]);
    if(!position)continue;
    const xy=map!.latLngToContainerPoint([position[1],position[0]]);
    if(occupied.some(point=>Math.abs(point.x-xy.x)<76&&Math.abs(point.y-xy.y)<24))continue;
    occupied.push(xy);
    const element=document.createElement('span');
    element.textContent=region.name;
    L.marker([position[1],position[0]],{pane:'chinaAdmin',icon:L.divIcon({className:'admin-label',html:element,iconSize:[100,22],iconAnchor:[50,11]}),interactive:false,keyboard:false}).addTo(labels);
   }
  }
  function refresh(){
   if(!active||map!.getZoom()<3||!map!.getBounds().intersects(chinaBounds)){group.clearLayers();labels.clearLayers();return;}
   if(loaded&&loadedLayer){if(group.getLayers().length===0)group.addLayer(loadedLayer);paintLabels(features);return;}
   if(loading)return;
   loading=true;
   json<FC>('data/admin1/china/provinces.geojson').then(data=>{
    if(!alive||!active)return;
    features=data.features;
    loadedLayer=L.geoJSON(data,{pane:'chinaAdmin',style:{color:'#fff0bd',weight:1.1,opacity:.92,fillColor:'#e6e2cd',fillOpacity:.06},onEachFeature:(feature,layer)=>{const region=feature.properties as Region;if(region?.name)layer.bindTooltip(`${region.name} · 教学省界`,{sticky:true});}});
    group.addLayer(loadedLayer);loaded=true;paintLabels(features);
   }).catch(()=>{}).finally(()=>{loading=false;});
  }
  map.on('moveend',refresh);
  refresh();
  return()=>{alive=false;map.off('moveend',refresh);group.remove();labels.remove();};
 },[map,active]);
 return active&&status?<div className="admin-load-error" role="status">{status}</div>:null;
}
export function AdminInfo({id,second,han,onRegion,onMode}:{id:string;second?:string;han:boolean;onRegion:(r:Region)=>void;onMode:()=>void}){
 const [data,setData]=useState<AdminIndex|null>(null),[error,setError]=useState(false);
 useEffect(()=>{let alive=true;json<AdminIndex>('data/admin1/index.json').then(g=>{if(alive)setData(g);}).catch(()=>{if(alive)setError(true);});return()=>{alive=false;};},[]);
 function list(key:string,label?:string){const item=data?.items[key];if(!item)return <p className="fine">此在线定位暂无已核验行政区分析。</p>;const groups=new Map<string,Region[]>();for(const code of item.regions){const r=data!.regions[code];if(!r)continue;groups.set(r.country,[...(groups.get(r.country)??[]),r]);}return <div key={key}>{label&&<strong className="admin-result-title">{label}</strong>}<p className="fine">{item.scope} · {item.excluded_china&&!item.regions.length?'中国部分待省界资料':`${item.regions.length} 个一级行政区`}</p>{[...groups].map(([country,regions])=><div className="admin-country" key={country}><h4>{country}</h4><div className="admin-chips">{regions.map(r=><button key={r.id} onClick={()=>onRegion(r)} title={`${r.original_name} · ${r.type}`}>{r.name}</button>)}</div></div>)}{item.china_source_status&&<p className="fine admin-source-warning">中国部分使用用户提供的历史 ADCODE93/99 省界；原始来源与坐标系说明缺失，仅作课程教学相交，不作权威划界。</p>}{item.excluded_china&&<p className="fine">涉及中国的部分未做省界相交计算；0 条计算记录不代表没有行政区。</p>}{!item.regions.length&&!item.excluded_china&&<p className="fine">该概化数据未得到超过阈值的相交区域；湖岸和河界偏差可能遗漏邻近行政区。</p>}{!!item.minor_contacts?.length&&<details className="admin-network"><summary>边界接触或微小相交（{item.minor_contacts.length}，待复核）</summary><p className="fine">低于统计阈值，不计作经过；概化偏差可能影响结果。</p><div className="admin-chips">{item.minor_contacts.map(k=>data!.regions[k]).filter(Boolean).map(r=><button key={r.id} onClick={()=>onRegion(r)}>{r.name}</button>)}</div></details>}{!!item.network_regions?.length&&<details className="admin-network"><summary>查看上游河网涉及地区（{item.network_regions.length}）</summary><p className="fine">{item.network_regions.map(k=>data!.regions[k]?.name).filter(Boolean).join('、')}。包含支流，不是干流经过顺序。</p></details>}</div>;}
 return <section id="admin-regions" className="admin-info" aria-label="涉及的省级行政区域"><div className="admin-heading"><h3>涉及的省级行政区域</h3><button onClick={onMode}>在卫星图上查看</button></div><p className="fine">省、州、州郡等一级行政区并列显示；不表示经过顺序或行政归属判定。</p>{error?<p role="status">行政区资料暂时未加载，请刷新重试。</p>:!data?<p role="status">正在读取行政区资料…</p>:<>{han?<div className="han-admin-reference"><strong>汉江 · 官方资料参考</strong><p>干流经过：{data.han_reference.mainstem.join('、')}。</p><p>整个汉江流域涉及：{data.han_reference.basin.join('、')}。</p><p className="fine">{data.han_reference.note}</p><a href={data.han_reference.source} target="_blank" rel="noreferrer">查看官方报告依据</a></div>:list(id,second?'A 点':undefined)}{second&&!second.startsWith('han-')&&list(second,'B 点')}{second?.startsWith('han-')&&!han&&<p className="fine">B 点为汉江：中国部分已按教学省界计算，并同时保留官方资料参考。</p>}<p className="fine admin-method">空间相交基于原始水体/集水区与省州面，不使用包围盒猜测；点接触不计入，细小相交可能因阈值遗漏。此名单不等于水系分支清单。</p><a className="fine" href={data.source_url} target="_blank" rel="noreferrer">{data.source} · 获取 {data.fetched_at.slice(0,10)}</a></>}</section>;
}

