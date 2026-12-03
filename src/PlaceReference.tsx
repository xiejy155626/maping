import React,{useEffect,useMemo,useRef,useState} from 'react';
import L from 'leaflet';
import {json,type FC} from './data';
import {nearestPlaces,boundsOf,coordinate,gridStep,type Place,type PlaceData} from './places';

export function PlaceReferenceMap({map,active,point,capitalsOnly=false,showGrid=true}:{map:L.Map|null;active:boolean;point:[number,number]|null;capitalsOnly?:boolean;showGrid?:boolean}){
  const [error,setError]=useState('');
  const activeRef=useRef(active),pointRef=useRef(point),paintRef=useRef<()=>void>(()=>{});
  activeRef.current=active;
  pointRef.current=point;

  useEffect(()=>{
    if(!map)return;
    let alive=true;
    const group=L.layerGroup().addTo(map),grid=L.layerGroup().addTo(map);
    let data:PlaceData|null=null;
    for(const [name,z] of [['placeNames',440],['coordinateGrid',210]] as const){
      if(!map.getPane(name)){
        map.createPane(name);
        map.getPane(name)!.style.zIndex=String(z);
      }
    }

    function paint(){
      const placePane=map!.getPane('placeNames');
      const gridPane=map!.getPane('coordinateGrid');
      if(placePane)placePane.style.display=activeRef.current?'':'none';
      if(gridPane)gridPane.style.display=activeRef.current&&showGrid?'':'none';
      if(!activeRef.current)return;
      if(!data){
        json<PlaceData>('data/places/cities.json').then(value=>{
          if(alive){data=value;setError('');paint();}
        }).catch(()=>{if(alive)setError('地名资料未加载成功，水体和影像仍可查看。');});
        return;
      }

      group.clearLayers();
      grid.clearLayers();
      const view=map!.getBounds(),zoom=map!.getZoom();
      const west=Math.max(-180,view.getWest()),east=Math.min(180,view.getEast());
      const south=Math.max(-80,view.getSouth()),north=Math.min(80,view.getNorth());

      if(showGrid){
        const step=gridStep(zoom);
        for(let lng=Math.ceil(west/step)*step;lng<east;lng+=step){
          L.polyline([[south,lng],[north,lng]],{pane:'coordinateGrid',color:'#dae7e2',weight:.7,opacity:.42,dashArray:'3 6',interactive:false}).addTo(grid);
          const text=document.createElement('span');
          text.textContent=coordinate(lng,'lng');
          L.marker([north-(north-south)*.04,lng],{pane:'placeNames',icon:L.divIcon({className:'coordinate-label',html:text,iconSize:[60,14],iconAnchor:[20,0]}),keyboard:false,interactive:false}).addTo(grid);
        }
        for(let lat=Math.ceil(south/step)*step;lat<north;lat+=step){
          L.polyline([[lat,west],[lat,east]],{pane:'coordinateGrid',color:'#dae7e2',weight:.7,opacity:.42,dashArray:'3 6',interactive:false}).addTo(grid);
          const text=document.createElement('span');
          text.textContent=coordinate(lat,'lat');
          L.marker([lat,west+(east-west)*.015],{pane:'placeNames',icon:L.divIcon({className:'coordinate-label',html:text,iconSize:[60,14],iconAnchor:[0,6]}),keyboard:false,interactive:false}).addTo(grid);
        }
      }

      const priority=new Set(pointRef.current?nearestPlaces(data.items,pointRef.current).map(value=>value.place.id):[]);
      const candidates=data.items.filter(place=>{
        if(!view.contains([place.coordinates[1],place.coordinates[0]]))return false;
        if(priority.has(place.id))return true;
        if(capitalsOnly)return place.capital_level==='country'||zoom>=3.5&&Boolean(place.capital_level);
        return zoom>=Math.min(place.min_zoom??6,8);
      });
      const visible=candidates.sort((a,b)=>
        Number(priority.has(b.id))-Number(priority.has(a.id))
        ||Number(Boolean(b.capital_level))-Number(Boolean(a.capital_level))
        ||a.rank-b.rank
      );
      const occupied:L.Point[]=[];
      for(const place of visible){
        const xy=map!.latLngToContainerPoint([place.coordinates[1],place.coordinates[0]]);
        if(occupied.some(value=>Math.abs(value.x-xy.x)<98&&Math.abs(value.y-xy.y)<26))continue;
        occupied.push(xy);
        const capital=Boolean(place.capital_level);
        L.circleMarker([place.coordinates[1],place.coordinates[0]],{
          pane:'placeNames',
          radius:capital?(place.capital_level==='country'?5:4):priority.has(place.id)?4:2.5,
          color:'#fffaf0',
          weight:1.5,
          fillColor:capital?'#b85f25':'#744c2b',
          fillOpacity:1,
          interactive:false
        }).addTo(group);
        const label=document.createElement('span');
        label.textContent=place.name;
        label.dataset.lng=String(place.coordinates[0]);
        label.dataset.lat=String(place.coordinates[1]);
        label.dataset.near=priority.has(place.id)?'1':'0';
        L.marker([place.coordinates[1],place.coordinates[0]],{
          pane:'placeNames',
          icon:L.divIcon({className:capital?'place-label capital-label':'place-label',html:label,iconSize:[140,24],iconAnchor:[-8,12]}),
          keyboard:false,
          interactive:false
        }).addTo(group);
        if(occupied.length>=45)break;
      }
    }

    paintRef.current=paint;
    map.on('moveend',paint);
    paint();
    return()=>{
      alive=false;
      map.off('moveend',paint);
      group.remove();
      grid.remove();
      paintRef.current=()=>{};
    };
  },[map,capitalsOnly,showGrid]);

  useEffect(()=>{paintRef.current();},[active,point?.[0],point?.[1]]);
  return active&&error?<div className="admin-load-error" role="status">{error}</div>:null;
}

export function LocationReference({name,point,geometry,kind,onShow,onCity}:{name:string;point:[number,number];geometry:FC|null;kind:string;onShow:()=>void;onCity:(city:Place)=>void}){
  const [data,setData]=useState<PlaceData|null>(null),[error,setError]=useState(false);
  useEffect(()=>{
    let alive=true;
    json<PlaceData>('data/places/cities.json').then(value=>{if(alive)setData(value);}).catch(()=>{if(alive)setError(true);});
    return()=>{alive=false;};
  },[]);
  const nearby=useMemo(()=>data?nearestPlaces(data.items,point):[],[data,point[0],point[1]]);
  const bounds=useMemo(()=>boundsOf(geometry),[geometry]);
  return <section className="location-reference" id="location-reference" aria-label="地理位置参照">
    <div className="admin-heading"><h3>地理位置参照</h3><button onClick={onShow}>查看卫星·行政地名</button></div>
    <p className="fine">{name} · {kind}。城市点用于认位置，不表示河湖属于该市辖区。</p>
    <dl className="facts"><div><dt>资料定位点</dt><dd>{coordinate(point[1],'lat')}<br/>{coordinate(point[0],'lng')}</dd></div>{bounds&&<><div><dt>数据纬度范围</dt><dd>{coordinate(bounds[1],'lat')}—{coordinate(bounds[3],'lat')}</dd></div><div><dt>数据经度范围</dt><dd>{coordinate(bounds[0],'lng')}—{coordinate(bounds[2],'lng')}</dd></div></>}</dl>
    <h4>附近已收录城市</h4>
    <p className="fine">方向和距离以资料定位点为起点，不是距整条河流或湖岸的距离。</p>
    {error?<p className="fine">城市资料暂未加载成功，请刷新重试。</p>:!data?<p className="fine" role="status">正在读取地名资料…</p>:nearby.map(({place,distance,direction})=><button key={place.id} className="nearby-city" onClick={()=>onCity(place)}><span>{place.name}<small>{place.original}</small></span><span>{direction} · 约 {Math.round(distance)} km</span></button>)}
    <p className="fine">仅比较这份主要城市目录，并非所有居民点；距离为 WGS84 经纬度上的球面大圆近似值。水体范围来自原始数据，不是实时水面。</p>
    {data&&<a className="fine" href={data.source_url} target="_blank" rel="noreferrer">地名：{data.source} · 获取 {data.fetched_at.slice(0,10)}</a>}
  </section>;
}
