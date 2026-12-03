"""Build a small political-boundary-free place-name reference catalog.
Names and point coordinates come from Natural Earth. No administrative ownership inferred.
"""
import pathlib,json,zipfile,io,hashlib,datetime,gzip
import shapefile,requests,sys
ROOT=pathlib.Path(__file__).resolve().parents[1];raw=ROOT/'data/places';p=raw/'ne_10m_populated_places.zip'
if not p.exists():
 raw.mkdir(parents=True,exist_ok=True);url='https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_populated_places.zip';session=requests.Session();session.trust_env='--direct' not in sys.argv;r=session.get(url,timeout=(20,120));r.raise_for_status();p.write_bytes(r.content);(raw/'full-source.json').write_text(json.dumps(dict(source=url,status=r.status_code,bytes=len(r.content),sha256=hashlib.sha256(r.content).hexdigest(),fetched_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),headers=dict(r.headers))),encoding='utf8')
z=zipfile.ZipFile(p);stem=next(n[:-4] for n in z.namelist() if n.endswith('.shp'));r=shapefile.Reader(shp=io.BytesIO(z.read(stem+'.shp')),dbf=io.BytesIO(z.read(stem+'.dbf')),encoding='utf8');prj=z.read(stem+'.prj').decode();assert 'WGS_1984' in prj or 'WGS 84' in prj
items=[]
for sr in r.iterShapeRecords():
 d={k.lower():v for k,v in sr.record.as_dict().items()};xy=sr.shape.points[0];name=d.get('name_zh') or d.get('name_en') or d.get('name')
 if not name:continue
 feature_class=str(d.get('featurecla') or '')
 capital_level='country' if feature_class.startswith('Admin-0 capital') else 'admin1' if feature_class.startswith('Admin-1 capital') else 'admin1-region' if feature_class.startswith('Admin-1 region capital') else None
 items.append(dict(id=str(d['ne_id']),name=name,original=d.get('name_en') or d['name'],coordinates=[round(xy[0],5),round(xy[1],5)],rank=d.get('scalerank',5),min_zoom=d.get('min_zoom',5),capital_level=capital_level))
meta=json.loads((raw/'full-source.json').read_text(encoding='utf8'));out=ROOT/'public/data/places';out.mkdir(exist_ok=True,parents=True)
g=dict(items=items,source='Natural Earth Populated Places 1:10m',source_url='https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/',fetched_at=meta['fetched_at'],crs='WGS84',coverage_note='Selected major cities and towns; not an exhaustive settlement catalog or administrative boundary dataset.')
b=json.dumps(g,ensure_ascii=False,separators=(',',':')).encode('utf8');(out/'cities.json').write_bytes(b);packed=gzip.compress(b,compresslevel=9,mtime=0);(out/'cities.json.gz').write_bytes(packed)
registry=ROOT/'src/compressedData.json';keys=json.loads(registry.read_text(encoding='utf8'));keys['data/places/cities.json']=hashlib.sha256(b).hexdigest()[:16];registry.write_text(json.dumps(keys,separators=(',',':')),encoding='utf8')
(raw/'processing.json').write_text(json.dumps(dict(source=meta['source'],input_sha256=meta['sha256'],crs_wkt=prj,encoding='UTF-8',count=len(items),bytes=len(b),transfer_bytes=len(packed),method='Use source name_zh then name_en/name and actual point geometry. Preserve source FEATURECLA as display-only capital_level for Admin-0/Admin-1 capital styling; omit country ownership and population fields. No generated place names or invented capitals.',processed_at=datetime.datetime.now(datetime.timezone.utc).isoformat()),indent=2),encoding='utf8')
print('cities',len(items),'JSON',len(b),'gzip',len(packed),flush=True)
for city in ['九江','南昌','景德镇']:
 print(city.encode('unicode_escape').decode(),[(i['name'].encode('unicode_escape').decode(),i['coordinates']) for i in items if city in i['name']])

perf=ROOT/'data/client-performance.json'
if perf.exists():
 report=json.loads(perf.read_text(encoding='utf8'));report.update(compressed_resources=len(keys),original_bytes=sum((ROOT/'public'/k).stat().st_size for k in keys),compressed_bytes=sum(pathlib.Path(str(ROOT/'public'/k)+'.gz').stat().st_size for k in keys),places_transfer_bytes=len(packed));perf.write_text(json.dumps(report,separators=(',',':')),encoding='utf8')
