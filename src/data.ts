import compressedData from './compressedData.json' with {type:'json'};
import type {FeatureCollection,Feature,Geometry} from 'geojson';
export type FC=FeatureCollection;
export interface Preset {id:string;name:string;region:string;lat:number;lng:number;note:string;area_km2:number;api_area_km2:string;outlet:[number,number];nearest_network:[number,number];distance_to_network_m:number;river_within_buffer_ratio:number;fetched_at:string;bytes:number;river_count:number;method:string;precision:string;source:string}
export interface Basin {watershed:FC;rivers:FC;meta?:Preset}
export interface Part {area_km2:number;feature:Feature<Geometry>|null}
export interface Comparison {intersection:Part;a_only:Part;b_only:Part}
const cache=new Map<string,Promise<unknown>>();
export function json<T>(path:string,signal?:AbortSignal):Promise<T>{
 const url=import.meta.env.BASE_URL+path;
 if(!signal&&cache.has(url))return cache.get(url) as Promise<T>;
 const hash=(compressedData as Record<string,string>)[path];
 const promise=(async()=>{if(hash&&typeof DecompressionStream!=='undefined'){try{const r=await fetch(url+'.gz?v='+hash,{signal,cache:'force-cache'});if(!r.ok||!r.body)throw Error('encoded resource unavailable');const g=r.headers.get('Content-Encoding')==='gzip'?await r.json():await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();if(!g)throw Error('数据为空');return g;}catch(e){if(signal?.aborted)throw e;}}
 const r=await fetch(url+(hash?'?v='+hash:''),{signal,cache:hash?'force-cache':'default'});if(!r.ok)throw Error(`数据加载失败（HTTP ${r.status}）`);const g=await r.json();if(!g)throw Error('数据为空');return g;})();
 if(!signal){cache.set(url,promise);promise.catch(()=>cache.delete(url));}return promise;
}
export function validate(g:unknown,kind:'watershed'|'rivers'):FC{
 const fc=g as FC;
 const types=kind==='watershed'?['Polygon','MultiPolygon']:['LineString','MultiLineString'];
 if(fc?.type!=='FeatureCollection'||!fc.features?.length||fc.features.some(f=>!f.geometry||!types.includes(f.geometry.type)))throw Error('接口返回空数据或不支持的 GeoJSON 结构');
 const position=(p:unknown):boolean=>Array.isArray(p)&&p.length>=2&&typeof p[0]==='number'&&typeof p[1]==='number'&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;
 const line=(p:unknown):boolean=>Array.isArray(p)&&p.length>=2&&p.every(position);
 const ring=(p:unknown):boolean=>line(p)&&Array.isArray(p)&&p.length>=4&&p[0][0]===p[p.length-1][0]&&p[0][1]===p[p.length-1][1];
 const polygon=(p:unknown):boolean=>Array.isArray(p)&&p.length>0&&p.every(ring);
 for(const f of fc.features){const g=f.geometry;let valid=false;if(g.type==='Polygon')valid=polygon(g.coordinates);if(g.type==='MultiPolygon')valid=g.coordinates.length>0&&g.coordinates.every(polygon);if(g.type==='LineString')valid=line(g.coordinates);if(g.type==='MultiLineString')valid=g.coordinates.length>0&&g.coordinates.every(line);if(!valid)throw Error('接口返回空几何或无效经纬度');}
 return fc;
}
export const fmt=(n:number)=>n.toLocaleString('zh-CN',{maximumFractionDigits:1});
export function download(content:Blob,filename:string){const a=document.createElement('a');a.href=URL.createObjectURL(content);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
export function orderStages(g:FC,stage:number):FC{
 const ranks=[...new Set(g.features.map(f=>Number(f.properties?.sorder)||1))].sort((a,b)=>b-a);
 const allowed=ranks.slice(0,Math.ceil(ranks.length*stage));
 return {...g,features:g.features.filter(f=>allowed.includes(Number(f.properties?.sorder)||1))};
}
