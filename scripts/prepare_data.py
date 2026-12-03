"""Analysis geometry is never simplified. Display only: 150 m simplification.
Boolean operations: GEOS/Shapely in EPSG:6933 equal-area metres, /1e6 km².
"""
import json,pathlib,sys
from shapely.geometry import shape,mapping,Point
from shapely.ops import transform,unary_union,nearest_points
from shapely import make_valid
from pyproj import Transformer
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from fetch_data import POINTS
forward=Transformer.from_crs(4326,6933,always_xy=True).transform
inverse=Transformer.from_crs(6933,4326,always_xy=True).transform
def load(p):return json.loads(p.read_text(encoding='utf-8'))
def save(p,g):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(g,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
def feature(g,props=None):return dict(type='Feature',geometry=mapping(g),properties=props or {})
manifest=[];geoms={};report=[]
minimum={'han-xiangyang':80000,'han-wuhan':140000,'rhine-koblenz':90000,'rhine-bonn':130000,'mississippi':2000000,'amazon':4000000,'nile':2000000,'murray':50000}
for id,name,region,lat,lng,note in POINTS:
 w=load(ROOT/f'data/raw/{id}-watershed.geojson');r=load(ROOT/f'data/raw/{id}-upstream_rivers.geojson');wm=load(ROOT/f'data/raw/{id}-watershed.meta.json');rm=load(ROOT/f'data/raw/{id}-upstream_rivers.meta.json')
 raw_geom=unary_union([shape(f['geometry']) for f in w['features']]);geom=make_valid(transform(forward,raw_geom));geoms[id]=geom
 lines=unary_union([transform(forward,shape(f['geometry'])) for f in r['features']]);point=transform(forward,Point(lng,lat));nearest=nearest_points(point,lines)[1];near=transform(inverse,nearest)
 area=geom.area/1e6;distance=point.distance(lines);inside=lines.intersection(geom.buffer(500)).length/lines.length
 assert area>minimum[id],(id,area,'unexpected basin size')
 assert distance<3000,(id,distance,'outlet not near river')
 assert inside>.90,(id,inside,'river outside basin')
 props=w['features'][0]['properties'];outlet=[float(props['outlet_lng']),float(props['outlet_lat'])]
 meta=dict(id=id,name=name,region=region,lat=lat,lng=lng,note=note,area_km2=area,api_area_km2=props.get('area_km2'),outlet=outlet,nearest_network=[near.x,near.y],distance_to_network_m=round(distance,1),river_within_buffer_ratio=round(inside,6),fetched_at=wm['fetched_at'],bytes=wm['bytes']+rm['bytes'],river_count=len(r['features']),method='EPSG:6933 / GEOS / km²',precision='low',source='https://mghydro.com/watersheds/',topology='unverified; staged by descending Strahler order; not travel time')
 manifest.append(meta)
 display_w=dict(type='FeatureCollection',features=[feature(transform(inverse,geom.simplify(150,preserve_topology=True)),dict(area_km2=area))])
 display_r=dict(type='FeatureCollection',features=[feature(transform(inverse,transform(forward,shape(f['geometry'])).simplify(150,preserve_topology=True)),f['properties']) for f in r['features']])
 save(ROOT/f'public/data/{id}.json',dict(watershed=display_w,rivers=display_r))
 # Full geometry stays available for export and offline analysis.
 save(ROOT/f'public/data/analysis/{id}.json',dict(watershed=w,rivers=r,meta=meta))
 report.append(dict(**meta,valid=geom.is_valid,repair_applied=not transform(forward,raw_geom).is_valid,display_simplify_m=150,requests=[wm,rm]))
comparisons={}
for i,a in enumerate(manifest):
 for b in manifest[i:]:
  ga,gb=geoms[a['id']],geoms[b['id']]
  parts={'intersection':ga.intersection(gb),'a_only':ga.difference(gb),'b_only':gb.difference(ga)}
  key=a['id']+'__'+b['id'];result={k:dict(area_km2=g.area/1e6,feature=None if g.is_empty else feature(transform(inverse,g))) for k,g in parts.items()}
  assert abs(result['intersection']['area_km2']+result['a_only']['area_km2']-a['area_km2'])<.01
  assert abs(result['intersection']['area_km2']+result['b_only']['area_km2']-b['area_km2'])<.01
  save(ROOT/f'public/data/comparisons/{key}.json',result)
  comparisons[key]={k:v['area_km2'] for k,v in result.items()}
save(ROOT/'public/data/manifest.json',manifest)
save(ROOT/'data/validation.json',dict(points=report,comparisons=comparisons,method='WGS84 -> EPSG:6933 via pyproj; make_valid if invalid; GEOS intersection/difference; metres² / 1e6; simplified copies ONLY for display.'))
for m in manifest:print(m['id'],round(m['area_km2']),m['distance_to_network_m'],m['river_within_buffer_ratio'])
