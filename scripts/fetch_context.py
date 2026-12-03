"""Natural Earth physical land + INTERNAL administrative lines only.
No country polygons/political international boundaries are used.
"""
import requests, zipfile, io, pathlib, json, datetime, hashlib
import shapefile
from shapely.geometry import shape,mapping,box
ROOT=pathlib.Path(__file__).resolve().parents[1]
s=requests.Session();s.trust_env=False
out=ROOT/'data/context';out.mkdir(parents=True,exist_ok=True)
sources=[('land','https://naturalearth.s3.amazonaws.com/110m_physical/ne_110m_land.zip'),('admin-internal','https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_1_states_provinces_lines.zip')]
for name,url in sources:
 target=out/url.rsplit('/',1)[1]
 if not target.exists():
  r=s.get(url,timeout=90);r.raise_for_status();target.write_bytes(r.content)
 z=zipfile.ZipFile(target);stem=next(n[:-4] for n in z.namelist() if n.endswith('.shp'))
 reader=shapefile.Reader(shp=io.BytesIO(z.read(stem+'.shp')),shx=io.BytesIO(z.read(stem+'.shx')),dbf=io.BytesIO(z.read(stem+'.dbf')),encoding='utf-8')
 features=[]
 for sr in reader.iterShapeRecords():
  if sr.shape.shapeType==0:continue
  geom=shape(sr.shape.__geo_interface__);props=sr.record.as_dict()
  # Exclude China entirely from non-authoritative administrative context.
  if name=='admin-internal':
   if props.get('ADM0_A3',props.get('adm0_a3')) not in ['USA','DEU','BRA','AUS','EGY']:continue
  features.append(dict(type='Feature',geometry=mapping(geom),properties={'name':props.get('NAME',props.get('name',''))}))
 fc=dict(type='FeatureCollection',features=features)
 (ROOT/'public/data'/f'{name}.geojson').write_text(json.dumps(fc,separators=(',',':')),encoding='utf-8')
 (out/f'{name}.meta.json').write_text(json.dumps(dict(source=url,fetched_at=datetime.datetime.fromtimestamp(target.stat().st_mtime,datetime.timezone.utc).isoformat(),processed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),sha256=hashlib.sha256(target.read_bytes()).hexdigest(),processing='Physical coastlines; internal ADM1 lines limited to USA DEU BRA AUS EGY; NO country borders, NO China boundaries',license='Natural Earth public domain'),indent=2),encoding='utf-8')
 print(name,len(features),flush=True)
