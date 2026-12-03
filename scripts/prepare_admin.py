"""ADM1 intersections on original geometry; display simplification is independent.
China/Hong Kong/Macao/Taiwan boundaries are excluded from foreign boundary products.
No exterior country boundary strokes are rendered. Han facts are sourced references,
never mislabeled as computed results of a selected outlet.
"""
import pathlib,json,zipfile,io,datetime,hashlib,time
import requests,shapefile
from shapely.geometry import shape,mapping
from shapely.ops import transform,unary_union,linemerge
from shapely import make_valid,STRtree
from pyproj import Transformer
ROOT=pathlib.Path(__file__).resolve().parents[1];raw=ROOT/'data/admin1';out=ROOT/'public/data/admin1'
raw.mkdir(exist_ok=True,parents=True);out.mkdir(exist_ok=True,parents=True)
def rounded(v):
 if isinstance(v,float):return round(v,5)
 if isinstance(v,(list,tuple)):return [rounded(x) for x in v]
 if isinstance(v,dict):return {k:rounded(x) for k,x in v.items()}
 return v
def save(p,g):p.write_text(json.dumps(rounded(g),ensure_ascii=False,separators=(',',':')),encoding='utf8')
f=raw/'ne_10m_admin_1_states_provinces.zip';url='https://naturalearth.s3.amazonaws.com/10m_cultural/'+f.name
if not f.exists():
 s=requests.Session();s.trust_env=False;r=s.get(url,timeout=180);r.raise_for_status();f.write_bytes(r.content)
 save(raw/'source.json',dict(source=url,status=r.status_code,headers=dict(r.headers),fetched_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),bytes=len(r.content),sha256=hashlib.sha256(r.content).hexdigest()))
z=zipfile.ZipFile(f);stem=next(n[:-4] for n in z.namelist() if n.endswith('.shp'))
sf=shapefile.Reader(shp=io.BytesIO(z.read(stem+'.shp')),dbf=io.BytesIO(z.read(stem+'.dbf')),encoding='utf8')
fwd=Transformer.from_crs(4326,6933,always_xy=True).transform;inv=Transformer.from_crs(6933,4326,always_xy=True).transform
regions=[];geoms=[];excluded=[];display=[];labels=[];grouped={};unnamed=0
palette=['#e4e3ca','#dce8d7','#e9ddca','#d6e5e5','#e5deea','#ece5d6']
for sr in sf.iterShapeRecords():
 if sr.shape.shapeType==0:continue
 p=sr.record.as_dict();g=make_valid(shape(sr.shape.__geo_interface__))
 if g.geom_type=='GeometryCollection':g=unary_union([x for x in g.geoms if x.geom_type in ['Polygon','MultiPolygon']])
 if p.get('adm0_a3') in ['CHN','HKG','MAC','TWN'] or p.get('geonunit') in ['China','Hong Kong S.A.R.','Macao S.A.R.','Taiwan']:
  excluded.append(g);continue
 if g.is_empty:continue
 if not (p.get('name') or p.get('name_en') or p.get('name_zh')):
  unnamed+=1;continue
 aggregate=p.get('region') if p.get('adm0_a3') in ['FRA','ESP','ITA','BEL'] else p.get('geonunit') if p.get('adm0_a3')=='GBR' else None
 id=p.get('adm1_code') or str(p.get('ne_id'))
 if aggregate:
  id=p['adm0_a3']+'-region-'+(p.get('region_cod') or aggregate) if p['adm0_a3']!='GBR' else 'GBR-country-'+aggregate
  p=dict(p,name=aggregate,name_en=aggregate,name_zh='',type_en='Region / first-level division')
 entry=grouped.setdefault(id,dict(properties=p,geometries=[]));entry['geometries'].append(g)
for id,entry in grouped.items():
 p=entry['properties'];g=make_valid(unary_union(entry['geometries']));country=p.get('admin') or p.get('geonunit') or p.get('adm0_a3')
 prop=dict(id=id,name=p.get('name_zh') or p.get('name_en') or p.get('name'),original_name=p.get('name_en') or p.get('name'),country=country,code=p.get('adm0_a3'),level='一级行政区',type=p.get('type_en') or p.get('type'),color=palette[sum(map(ord,id))%len(palette)])
 pg=transform(fwd,g);simp=transform(inv,pg.simplify(800,preserve_topology=True));pt=g.representative_point();prop['label']=[pt.x,pt.y]
 regions.append(prop);geoms.append(g);display.append(dict(type='Feature',geometry=mapping(simp),properties=prop))
print('Regions prepared:',len(regions),flush=True)
tree=STRtree(geoms);ex=STRtree(excluded);index={};checks={}
def union(fc):return make_valid(unary_union([shape(f['geometry']) for f in fc['features'] if f.get('geometry')]))
def hits(g,kind):
 found=[];minor=[]
 for i in tree.query(g,predicate='intersects'):
  cut=make_valid(g.intersection(geoms[i]));projected=transform(fwd,cut)
  # Point-only boundary contacts never become a visited administrative region.
  measure=projected.length if kind=='river' else projected.area
  if measure>=(100 if kind=='river' else 10000):found.append(regions[i]['id'])
  elif not cut.is_empty:minor.append(regions[i]['id'])
 found.sort(key=lambda id:next((r['country']+r['name'] for r in regions if r['id']==id),id))
 return dict(regions=found,minor_contacts=sorted(minor),excluded_china=bool(len(ex.query(g,predicate='intersects'))),scope='河流命名线相交' if kind=='river' else '湖面相交' if kind=='lake' else '集水区相交')
for n,p in enumerate(sorted((ROOT/'public/data/water').glob('*.json'))):
 if p.name=='index.json':continue
 w=json.loads(p.read_text(encoding='utf8'));index[w['item']['id']]=hits(union(w['geometry']),w['item']['kind'])
 if n%300==0:print('Water intersections',n,flush=True)
for p in (ROOT/'public/data/analysis').glob('*.json'):
 b=json.loads(p.read_text(encoding='utf8'));index[p.stem]=hits(union(b['watershed']),'catchment');index[p.stem]['network_regions']=hits(union(b['rivers']),'river')['regions']
# Only common boundaries of two ADM1 polygons in the same country, no international edge.
lines=[]
for i,g in enumerate(geoms):
 for j in tree.query(g,predicate='intersects'):
  if j<=i or regions[i]['country']!=regions[j]['country']:continue
  shared=g.boundary.intersection(geoms[j].boundary)
  if shared.is_empty or shared.geom_type not in ['LineString','MultiLineString','GeometryCollection']:continue
  segs=[shared] if shared.geom_type=='LineString' else [x for x in shared.geoms if x.geom_type=='LineString']
  if segs:lines.extend(segs)
internal=linemerge(unary_union(lines)).simplify(.005,preserve_topology=True)
save(out/'regions.geojson',dict(type='FeatureCollection',features=display))
save(out/'internal.geojson',dict(type='FeatureCollection',features=[dict(type='Feature',geometry=mapping(internal),properties={'role':'internal-adm1-only'})]))
han=dict(mainstem=['陕西省','湖北省'],basin=['陕西省','湖北省','河南省','甘肃省','四川省','重庆市'],source='https://www.hbqj.gov.cn/xwzx/ztbd/yhyshj/qjhqzc/202501/P020250117645934441074.pdf',note='官方公开报告中的整条汉江/整个流域参考名单；不是当前出口的空间计算。中国省界待权威资料，不绘制。')
save(out/'index.json',dict(regions={r['id']:r for r in regions},items=index,han_reference=han,method='GEOS intersects on original WGS84 geometry; positive overlap checked in EPSG:6933; river >=100 m, lake/basin >=0.01 km². No buffer. Minor contacts retained separately. FRA ESP ITA BEL dissolved by source region, GBR by geonunit; no county detail in those countries. No order inferred.',source='Natural Earth ADM1 1:10m, v5.1.1',source_url='https://www.naturalearthdata.com/downloads/10m-cultural-vectors/',fetched_at=json.loads((raw/'source.json').read_text())['fetched_at'],display_simplification_m=800))
save(raw/'processing.json',dict(processed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),regions=len(regions),unnamed_skipped=unnamed,aggregation='FRA ESP ITA BEL source region; GBR constituent geonunit',water_bodies=len(index),excluded=['CHN','HKG','MAC','TWN'],method='Original geometry intersection, positive-dimensional EPSG:6933 threshold; display only simplified 800 m. Internal borders only same ADM0, no exterior country lines.',han_reference=han))
for id in ['lake-Q6403','lake-Q5513','lake-Q5505','han-wuhan','rhine-bonn']:
 print(id,index.get(id),flush=True)
