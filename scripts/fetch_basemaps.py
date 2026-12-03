"""Nine bounded NASA GIBS WMS map images; real composite imagery, not generated art.
Sequential requests and immutable successful cache. WMS output EPSG:3857 aligns
with Leaflet image overlays. These images are context, never analysis inputs.
"""
import requests,json,pathlib,time,datetime,hashlib
from pyproj import Transformer
ROOT=pathlib.Path(__file__).resolve().parents[1]
out=ROOT/'public/data/basemaps';out.mkdir(parents=True,exist_ok=True)
raw=ROOT/'data/basemaps';raw.mkdir(parents=True,exist_ok=True)
forward=Transformer.from_crs(4326,3857,always_xy=True)
inverse=Transformer.from_crs(3857,4326,always_xy=True)
url='https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi'
s=requests.Session();s.trust_env=False
from shapely.geometry import shape
points=json.loads((ROOT/'public/data/manifest.json').read_text(encoding='utf8'))
cases=[('world',[-180,-80,180,83])]
for p in points:
 w=json.loads((ROOT/f'data/raw/{p["id"]}-watershed.geojson').read_text(encoding='utf8'))
 bounds=shape(w['features'][0]['geometry']).bounds
 dx=(bounds[2]-bounds[0])*.65;dy=(bounds[3]-bounds[1])*.65
 cases.append((p['id'],[bounds[0]-dx,bounds[1]-dy,bounds[2]+dx,bounds[3]+dy]))
water_index=ROOT/'public/data/water/index.json'
if water_index.exists():
 for item in json.loads(water_index.read_text(encoding='utf8'))['items']:
  if item['kind']=='lake' and item['inflow_names']:
   west,south,east,north=item['bounds'];dx=(east-west)*.65;dy=(north-south)*.65
   cases.append((item['id'],[west-dx,south-dy,east+dx,north+dy]))
manifest={}
for id,(west,south,east,north) in cases:
 target=out/f'{id}.jpg';meta=raw/f'{id}.json'
 if target.exists() and meta.exists():
  old=json.loads(meta.read_text(encoding='utf8'))
  if old['params']['WIDTH']==2200:manifest[id]=old;print('cached',id,flush=True);continue
  archive=raw/'previous';archive.mkdir(exist_ok=True);target.replace(archive/f'{id}.jpg');meta.replace(archive/f'{id}.json')
 x1,y1=forward.transform(west,south);x2,y2=forward.transform(east,north)
 width=2200; height=max(300,min(2000,round(width*(y2-y1)/(x2-x1))))
 params=dict(SERVICE='WMS',REQUEST='GetMap',VERSION='1.1.1',LAYERS='BlueMarble_ShadedRelief_Bathymetry',SRS='EPSG:3857',BBOX=f'{x1},{y1},{x2},{y2}',WIDTH=width,HEIGHT=height,FORMAT='image/jpeg',STYLES='')
 t=time.perf_counter();r=s.get(url,params=params,timeout=90);r.raise_for_status();assert r.headers.get('Content-Type','').startswith('image/jpeg') and r.content[:2]==b'\xff\xd8'
 target.write_bytes(r.content)
 record=dict(source=url,url=r.url,params=params,status=r.status_code,headers=dict(r.headers),fetched_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),seconds=round(time.perf_counter()-t,3),bytes=len(r.content),sha256=hashlib.sha256(r.content).hexdigest(),bounds=[[south,west],[north,east]],file=f'data/basemaps/{id}.jpg',crs='EPSG:3857',attribution='Imagery provided by NASA Global Imagery Browse Services (GIBS), NASA/GSFC/EOSDIS',description='Blue Marble composite imagery with shaded relief and bathymetry; not real-time observations; no hydrological geometry generated from this raster.')
 meta.write_text(json.dumps(record,indent=2),encoding='utf8');manifest[id]=record;print(id,r.status_code,len(r.content),record['seconds'],flush=True);time.sleep(2)
(out/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf8')
