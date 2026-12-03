import L from 'leaflet';
import type {GeoJsonObject,Geometry,FeatureCollection,Feature,Position} from 'geojson';
import {download,type FC,type Preset} from './data';
interface Draw{geo:GeoJsonObject;color:string;fill?:string;opacity?:number;width?:number;dash?:string}
export async function renderPng(map:L.Map,land:FC,admin:FC|null,draws:Draw[],points:Preset[],a:Preset,b:Preset|undefined,compare:boolean,basemap:'imagery'|'terrain'|'offline'|'admin'='offline',water?:{kind:string;source:string}){
 const size=map.getSize(),scale=2,c=document.createElement('canvas');c.width=size.x*scale;c.height=(size.y+132)*scale;const ctx=c.getContext('2d');if(!ctx)throw Error('浏览器不支持 Canvas');ctx.scale(scale,scale);ctx.fillStyle='#edf1e9';ctx.fillRect(0,0,size.x,size.y);
 ctx.save();ctx.beginPath();ctx.rect(0,0,size.x,size.y);ctx.clip();
 const project=(p:Position)=>map.latLngToContainerPoint([p[1],p[0]]);
 function line(coords:Position[],close=false){coords.forEach((p,i)=>{const q=project(p);if(i===0)ctx!.moveTo(q.x,q.y);else ctx!.lineTo(q.x,q.y);});if(close)ctx!.closePath();}
 function geometry(g:Geometry){switch(g.type){case'Point':{const p=project(g.coordinates);ctx!.moveTo(p.x+5,p.y);ctx!.arc(p.x,p.y,5,0,Math.PI*2);break;}case'Polygon':g.coordinates.forEach(p=>line(p,true));break;case'MultiPolygon':g.coordinates.forEach(p=>p.forEach(r=>line(r,true)));break;case'LineString':line(g.coordinates);break;case'MultiLineString':g.coordinates.forEach(p=>line(p));break;case'GeometryCollection':g.geometries.forEach(geometry);}}
 function draw(obj:GeoJsonObject,color:string,fill?:string,opacity=.2,width=1,dash?:string){const o=obj as FeatureCollection|Feature;const features=o.type==='FeatureCollection'?o.features:[o as Feature];for(const f of features){if(!f.geometry)continue;ctx!.beginPath();geometry(f.geometry);ctx!.lineWidth=width;ctx!.setLineDash(dash?[4,4]:[]);if(fill){ctx!.globalAlpha=opacity;ctx!.fillStyle=fill;ctx!.fill('evenodd');}ctx!.globalAlpha=1;ctx!.strokeStyle=color;ctx!.stroke();}}
 draw(land,'#c4c9bd','#e4e6dc',1,.8);
 let rasterIncluded=false;
 {
  const bounds=map.getContainer().getBoundingClientRect(),raster=document.createElement('canvas');raster.width=c.width;raster.height=size.y*scale;const rc=raster.getContext('2d')!;rc.scale(scale,scale);
  for(const img of map.getContainer().querySelectorAll<HTMLImageElement>('img.leaflet-image-layer,img.leaflet-tile-loaded')){
   if(!img.complete||!img.naturalWidth||(img.crossOrigin!=='anonymous'&&!img.src.startsWith(location.origin)))continue;const r=img.getBoundingClientRect();if(r.right<bounds.left||r.left>bounds.right||r.bottom<bounds.top||r.top>bounds.bottom)continue;
   rc.drawImage(img,r.left-bounds.left,r.top-bounds.top,r.width,r.height);rasterIncluded=true;
  }
  if(rasterIncluded){try{rc.getImageData(0,0,1,1);ctx.drawImage(raster,0,0,size.x,size.y);}catch{rasterIncluded=false;}}
 }
 if(admin&&basemap==='admin'){for(const f of admin.features){if(f.properties?.role==='internal-adm1-only')draw(f,'#87938b',undefined,1,.8);else draw(f,f.properties?.color??'#e4e3ca',f.properties?.color??'#e4e3ca',.94,0);}ctx.fillStyle='#435851';ctx.font='12px sans-serif';for(const label of map.getContainer().querySelectorAll<HTMLElement>('.admin-label')){const rect=label.getBoundingClientRect(),mapRect=map.getContainer().getBoundingClientRect();const x=rect.left-mapRect.left+rect.width/2,y=rect.top-mapRect.top+rect.height/2;if(x<0||x>size.x||y<0||y>size.y)continue;ctx.textAlign='center';ctx.fillText(label.textContent??'',x,y+4);ctx.textAlign='left';}}
 if(admin&&basemap!=='admin')draw(admin,basemap==='imagery'&&rasterIncluded?'#fff9ea':'#867b6e',undefined,1,1,'4 4');for(const d of draws)draw(d.geo,d.color,d.fill,d.opacity,d.width,d.dash);
 for(const p of points){const q=project([p.lng,p.lat]);if(q.x<0||q.x>size.x||q.y<0||q.y>size.y)continue;ctx.setLineDash([]);ctx.beginPath();ctx.arc(q.x,q.y,p.id===a.id||p.id===b?.id?6:3,0,2*Math.PI);ctx.fillStyle=p.id===b?.id?'#be641d':'#096b9b';ctx.fill();ctx.fillStyle='#183e45';ctx.font='12px sans-serif';ctx.fillText(p.name,q.x+10,q.y-8);}
 if(!water)for(const p of [a,b].filter(Boolean)as Preset[]){const q=project(p.outlet);ctx.beginPath();ctx.arc(q.x,q.y,10,0,2*Math.PI);ctx.strokeStyle=p.id===b?.id?'#be641d':'#096b9b';ctx.setLineDash([3,2]);ctx.stroke();}
 ctx.restore();ctx.setLineDash([]);ctx.fillStyle='#183e45';ctx.font='bold 15px sans-serif';ctx.fillText('N ↑',size.x-45,30);
 // Scale is computed from the centre latitude, matching map geometry.
 const p1=map.containerPointToLatLng([25,size.y-25]),p2=map.containerPointToLatLng([125,size.y-25]);const metres=map.distance(p1,p2);const power=10**Math.floor(Math.log10(metres));const n=metres/power;const nice=(n>=5?5:n>=2?2:1)*power;const px=100*nice/metres;
 ctx.strokeStyle='#183e45';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(25,size.y-31);ctx.lineTo(25,size.y-25);ctx.lineTo(25+px,size.y-25);ctx.lineTo(25+px,size.y-31);ctx.stroke();ctx.font='12px sans-serif';ctx.fillText(nice>=1000?`${nice/1000} km`:`${nice} m`,25,size.y-37);
 ctx.fillStyle='#faf9f5';ctx.fillRect(0,size.y,size.x,132);ctx.fillStyle='#183e45';ctx.font='bold 20px sans-serif';ctx.fillText('溯水而上：这片水，来自哪里？',20,size.y+30);ctx.font='13px sans-serif';ctx.fillText(`${a.name}${compare&&b?' / '+b.name:''} · 获取 ${a.fetched_at.slice(0,10)} · WGS 84`,20,size.y+53);
 const legends=water?(water.kind==='lake'?[['#30a6b3','概化湖面范围'],['#be641d','有来源的入湖河流']]:[['#096b9b','河流线 / 搜索位置']]):compare?[['#096b9b','A 独有'],['#be641d','B 独有'],['#82549c','共同范围']]:[['#30a6b3','上游集水区'],['#096b9b','上游河网']];legends.forEach(([color,label],i)=>{ctx.fillStyle=color;ctx.fillRect(20+i*125,size.y+67,12,12);ctx.fillStyle='#183e45';ctx.fillText(label,38+i*125,size.y+78);});ctx.font='10px sans-serif';ctx.fillText(rasterIncluded?(basemap==='offline'?'影像 NASA GIBS / Blue Marble · 水文 Global Watersheds / MERIT':'底图 NASA GIBS / Esri, Vantor, Earthstar Geographics, GIS User Community'):'离线自然轮廓 © Natural Earth · 水文 © Global Watersheds / MERIT',20,size.y+100);if(basemap==='admin'){ctx.fillStyle='#faf9f5';ctx.fillRect(0,size.y+85,size.x,47);ctx.fillStyle='#183e45';ctx.fillText(`行政区 Natural Earth ADM1 · 水体 ${water?.source??'Global Watersheds / MERIT'} · 中国省界未绘制`,20,size.y+100);}
 if(water&&basemap!=='admin'){ctx.fillStyle='#faf9f5';ctx.fillRect(0,size.y+85,size.x,47);ctx.fillStyle='#183e45';ctx.fillText(`水体 ${water.source} · 底图 NASA GIBS / Esri（若已加载）`,20,size.y+100);}ctx.fillText(`谢景怡 202528007610010 · ${basemap==='admin'?'省州一级行政区底图':rasterIncluded?'真实影像底图（含 NASA 缓存）':'矢量备用底图（影像未包含）'} · 面积用原始几何计算。`,20,size.y+120);
 const blob=await new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG 编码失败')),'image/png'));download(blob,`upstream-${a.id}-map.png`);return URL.createObjectURL(blob);
}
