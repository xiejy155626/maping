"""Real Natural Earth 1:10m physical water catalog, never generated geometry.
Lake areas: original polygons -> EPSG:6933 -> m² / 1e6.
Lake Centerline and canals are excluded from river search/inflow evidence.
"""
import pathlib,json,zipfile,io,datetime,hashlib,unicodedata,time
import requests,shapefile
from shapely.geometry import shape,mapping,Point
from shapely.ops import unary_union,transform
from shapely import make_valid
from pyproj import Transformer
ROOT=pathlib.Path(__file__).resolve().parents[1]
raw=ROOT/'data/water-catalog';raw.mkdir(parents=True,exist_ok=True)
out=ROOT/'public/data/water';out.mkdir(parents=True,exist_ok=True)
forward=Transformer.from_crs(4326,6933,always_xy=True).transform
def norm(s):return ''.join(c for c in unicodedata.normalize('NFKD',str(s)).casefold() if not unicodedata.combining(c))
def save(p,v):p.write_text(json.dumps(v,ensure_ascii=False,separators=(',',':')),encoding='utf8')
groups={};source_meta={}
s=requests.Session();s.trust_env=False
for kind,layer in [('lake','ne_10m_lakes'),('river','ne_10m_rivers_lake_centerlines')]:
 url=f'https://naturalearth.s3.amazonaws.com/10m_physical/{layer}.zip';target=raw/f'{layer}.zip';meta=raw/f'{layer}.meta.json'
 if not target.exists():
  r=s.get(url,timeout=120);r.raise_for_status();target.write_bytes(r.content);save(meta,dict(source=url,status=r.status_code,headers=dict(r.headers),fetched_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),bytes=len(r.content),sha256=hashlib.sha256(r.content).hexdigest()));time.sleep(2)
 if not meta.exists():save(meta,dict(source=url,status=200,fetched_at=datetime.datetime.fromtimestamp(target.stat().st_mtime,datetime.timezone.utc).isoformat(),bytes=target.stat().st_size,sha256=hashlib.sha256(target.read_bytes()).hexdigest(),note='Successful inspected initial download reused from acquisition cache; original response headers were not retained.'))
 source_meta[kind]=json.loads(meta.read_text(encoding='utf8'))
 z=zipfile.ZipFile(target);stem=next(n[:-4] for n in z.namelist() if n.endswith('.shp'))
 sf=shapefile.Reader(shp=io.BytesIO(z.read(stem+'.shp')),dbf=io.BytesIO(z.read(stem+'.dbf')),encoding='utf8')
 for sr in sf.iterShapeRecords():
  p=sr.record.as_dict();name=p.get('name') or p.get('name_en');cls=p.get('featurecla','')
  if not name or sr.shape.shapeType==0:continue
  if kind=='river' and 'river' not in cls.lower():continue
  key=kind+'-'+str(p.get('wikidataid') or p['ne_id'])
  record=groups.setdefault(key,dict(kind=kind,properties=p,geometries=[],names=set()))
  record['geometries'].append(shape(sr.shape.__geo_interface__))
  for k,v in p.items():
   if (k.startswith('name') or k=='wikidataid') and v:record['names'].add(str(v))
catalog=[];details={}
aliases={'Lake Geneva':['日内瓦湖','莱芒湖','萊芒湖'],'Lake Victoria':['维多利亚湖','維多利亞湖'],'Lake Baikal':['贝加尔湖','貝加爾湖'],'Tai Hu':['太湖'],'Poyang Hu':['鄱阳湖'],'Dongting Hu':['洞庭湖']}
for id,g in groups.items():
 p=g['properties'];geom=make_valid(unary_union(g['geometries']));g['geometry']=geom
 names=sorted(g['names']|set(aliases.get(p.get('name'),[])))
 name=p.get('name_zh') or p.get('name_en') or p['name']
 if p.get('name')=='Lake Geneva':name='日内瓦湖（莱芒湖）'
 if p.get('name')=='Lake Victoria':name='维多利亚湖'
 q=geom.representative_point();area=transform(forward,geom).area/1e6 if g['kind']=='lake' else None
 item=dict(id=id,kind=g['kind'],name=name,original_name=p['name'],names=names,coordinates=[q.x,q.y],bounds=list(geom.bounds),feature_class=p['featurecla'],area_km2=area,area_method='EPSG:6933 / original generalized polygon / km²' if area is not None else None,source='Natural Earth physical vectors 1:10m',source_url=source_meta[g['kind']]['source'],fetched_at=source_meta[g['kind']]['fetched_at'],resolution_note='1:10 million cartographic generalization; not a surveyed or current shoreline',file=f'data/water/{id}.json',inflow_names=[])
 feature=dict(type='Feature',geometry=mapping(geom),properties=dict(id=id,name=name,kind=g['kind'],source=item['source'],area_km2=area))
 detail=dict(item=item,geometry=dict(type='FeatureCollection',features=[feature]),inflows=dict(type='FeatureCollection',features=[]),inflow_evidence=[])
 catalog.append(item);details[id]=detail
cases=[
 ('Lake Baikal','Selenga',[106.55,52.28],'色楞格河','https://world-heritage-datasheets.unep-wcmc.org/datasheet/output/site/lake-baikal/'),
 ('Lake Victoria','Kagera',[31.77,-.94],'卡盖拉河','https://www.fao.org/4/w4347e/w4347e0k.htm'),
 ('Lake Geneva','Rhone',[6.86,46.39],'罗讷河（上游入湖段）','https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2020WR029283')
]
checks=[]
for lake_name,river_name,anchor,display,source in cases:
 lakes=[i for i in catalog if norm(i['original_name'])==norm(lake_name) and i['kind']=='lake']
 rivers=[i for i in catalog if norm(i['original_name'])==norm(river_name) and i['kind']=='river']
 if not lakes or not rivers:print('unavailable inflow',lake_name,river_name,flush=True);continue
 lake=lakes[0];lg=groups[lake['id']]['geometry'];lp=transform(forward,lg);ap=transform(forward,Point(anchor))
 candidates=[]
 for r in rivers:
  rg=groups[r['id']]['geometry'];lines=list(rg.geoms) if rg.geom_type=='MultiLineString' else [rg]
  for line in lines:
   projected=transform(forward,line)
   candidates.append((projected.distance(ap),line,projected))
 candidates.sort(key=lambda x:x[0]);distance,line,projected=candidates[0]
 gap=projected.distance(lp)
 if distance>25000 or gap>10000:print('rejected inflow proximity',lake_name,distance,gap,flush=True);continue
 # Show a sourced river component, not a synthetic connector or lake centreline.
 f=dict(type='Feature',geometry=mapping(line),properties=dict(name=display,role='documented_inflow',direction_basis='Independent named-river evidence; no direction inferred from coordinate order',evidence_url=source,source='Natural Earth River feature; excludes Lake Centerline',shoreline_gap_m=round(gap,1)))
 d=details[lake['id']];d['inflows']['features'].append(f);d['inflow_evidence'].append(dict(name=display,url=source,shoreline_gap_m=round(gap,1),note='Selected upstream component by documented river identity and approximate mouth anchor; no artificial shore connector. Not an exhaustive tributary inventory.'));lake['inflow_names'].append(display)
 checks.append(dict(lake=lake_name,river=display,source=source,anchor_distance_m=round(distance,1),shoreline_gap_m=round(gap,1)))
for id,d in details.items():save(out/f'{id}.json',d)
save(out/'index.json',dict(items=catalog,counts={k:sum(i['kind']==k for i in catalog) for k in ['lake','river']},coverage='Named major rivers/lakes in Natural Earth 1:10m, not all water bodies worldwide',sources=source_meta))
save(raw/'processing.json',dict(processed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),lake_area='Shapely make_valid + EPSG:6933; original generalized boundaries',excluded=['Lake Centerline','Canal','unnamed features'],inflow_checks=checks,limitations='No lake catchment or flow/volume statistics inferred. Named inflows only for three sourced demonstration lakes.'))
print('catalog',len(catalog),'inflows',checks,flush=True)
