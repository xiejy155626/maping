"""Static client acceleration only. Never changes analytical geometry or statistics.
Build search-only fields, ADM1 display tiles and gzip payloads with content hashes.
"""
from pathlib import Path
import json,gzip,hashlib,math
from shapely.geometry import shape,mapping,box
from shapely import STRtree,make_valid
from shapely.ops import transform
from pyproj import Transformer
ROOT=Path(__file__).resolve().parents[1];DATA=ROOT/'public/data';OUT=DATA/'admin1/view';OUT.mkdir(parents=True,exist_ok=True)
def rounded(v):
 if isinstance(v,float):return round(v,5)
 if isinstance(v,(tuple,list)):return [rounded(x) for x in v]
 if isinstance(v,dict):return {k:rounded(x) for k,x in v.items()}
 return v
def save(p,v):p.write_text(json.dumps(rounded(v),ensure_ascii=False,separators=(',',':')),encoding='utf8')
full=json.loads((DATA/'water/index.json').read_text(encoding='utf8'))
fields=['id','kind','name','original_name','names','coordinates','file','trace_file','network_file','inflow_names']
lean=dict(counts=full['counts'],items=[{k:i[k] for k in fields if k in i} for i in full['items']]);save(DATA/'water/search.json',lean)
fc=json.loads((DATA/'admin1/regions.geojson').read_text(encoding='utf8'));internal=shape(json.loads((DATA/'admin1/internal.geojson').read_text())['features'][0]['geometry']);geoms=[make_valid(shape(f['geometry'])) for f in fc['features']];tree=STRtree(geoms)
fwd=Transformer.from_crs(4326,6933,always_xy=True).transform;inv=Transformer.from_crs(6933,4326,always_xy=True).transform
overview=[]
for f,g in zip(fc['features'],geoms):
 pg=transform(fwd,g).simplify(18000,preserve_topology=False)
 if pg.is_empty:continue
 overview.append(dict(type='Feature',geometry=mapping(transform(inv,pg)),properties=f['properties']))
overlines=internal.simplify(.12,preserve_topology=False)
overview.append(dict(type='Feature',geometry=mapping(overlines),properties={'role':'internal-adm1-only'}));save(OUT/'overview.json',dict(type='FeatureCollection',features=overview))
tiles=[]
for y in range(-6,9):
 for x in range(-18,18):
  bounds=[x*10,y*10,(x+1)*10,(y+1)*10];rect=box(*bounds);features=[]
  for i in tree.query(rect,predicate='intersects'):
   cut=make_valid(geoms[i].intersection(rect))
   if cut.is_empty or cut.area<1e-10:continue
   if cut.geom_type=='GeometryCollection':
    from shapely.ops import unary_union
    cut=unary_union([p for p in cut.geoms if p.geom_type in ['Polygon','MultiPolygon']])
   if cut.is_empty:continue
   features.append(dict(type='Feature',geometry=mapping(cut),bbox=list(cut.bounds),properties=fc['features'][i]['properties']))
  if not features:continue
  line=internal.intersection(rect)
  if not line.is_empty:features.append(dict(type='Feature',geometry=mapping(line),properties={'role':'internal-adm1-only'}))
  file=f'admin1/view/tile-{x}-{y}.json';save(DATA/file,dict(type='FeatureCollection',features=features));tiles.append(dict(file='data/'+file,bounds=bounds))
save(OUT/'tiles.json',dict(tile_degrees=10,overview='data/admin1/view/overview.json',tiles=tiles,method='Display-only 10 degree clips from existing simplified ADM1; overview simplified 18 km; no changes to raw analytical geometry.'))
paths=[DATA/'water/search.json',DATA/'admin1/index.json',DATA/'admin1/china/provinces.geojson',DATA/'admin1/china/metadata.json',DATA/'manifest.json',DATA/'land.geojson',DATA/'basemaps/manifest.json',DATA/'world-water/rivers.geojson',DATA/'world-water/lakes.geojson',DATA/'world-water/metadata.json',*OUT.glob('*.json'),*(DATA/'comparisons').glob('*.json')]
paths += [p for p in (DATA/'water').glob('*.json') if p.name not in ['index.json','search.json'] and p.stat().st_size>32768]
if (DATA/'places/cities.json').exists():paths.append(DATA/'places/cities.json')
paths += [DATA/(p['id']+'.json') for p in json.loads((DATA/'manifest.json').read_text(encoding='utf8'))]
compressed={};original_bytes=compressed_bytes=0
for p in paths:
 if not p.exists():continue
 b=p.read_bytes();packed=gzip.compress(b,compresslevel=9,mtime=0)
 # Tiny files do not benefit enough to justify an extra encoded path.
 if len(b)<2048:continue
 p.with_suffix(p.suffix+'.gz').write_bytes(packed);key='data/'+p.relative_to(DATA).as_posix();compressed[key]=hashlib.sha256(b).hexdigest()[:16];original_bytes+=len(b);compressed_bytes+=len(packed)
save(ROOT/'src/compressedData.json',compressed)
report=dict(search_before_bytes=(DATA/'water/index.json').stat().st_size,search_now_bytes=(DATA/'water/search.json').stat().st_size,search_transfer_bytes=(DATA/'water/search.json.gz').stat().st_size,admin_previous_initial_bytes=(DATA/'admin1/regions.geojson').stat().st_size+(DATA/'admin1/internal.geojson').stat().st_size,admin_overview_transfer_bytes=(OUT/'overview.json.gz').stat().st_size,admin_tile_index_transfer_bytes=(OUT/'tiles.json.gz').stat().st_size,tiles=len(tiles),compressed_resources=len(compressed),original_bytes=original_bytes,compressed_bytes=compressed_bytes,method='gzip level9 deterministic mtime0; cache URLs keyed by original content SHA256; decoded by native DecompressionStream with plain JSON fallback')
save(ROOT/'data/client-performance.json',report);print(json.dumps(report),flush=True)

coverage=json.loads((DATA/'admin1/index.json').read_text(encoding='utf8'));save(ROOT/'src/adminCoverage.json',sorted(k for k,v in coverage['items'].items() if v['excluded_china']))
