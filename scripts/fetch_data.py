"""Sequential, resumable acquisition. python scripts/fetch_data.py [--direct]
Never retries automatically; rerun explicitly after inspecting failures.
"""
import argparse, datetime, hashlib, json, pathlib, time
import requests
ROOT = pathlib.Path(__file__).resolve().parents[1]
POINTS = [
 ('han-xiangyang','汉江 · 襄阳','亚洲 / 中国',32.025,112.145,'汉江中游，观察上游来水。'),
 ('han-wuhan','汉江 · 武汉','亚洲 / 中国',30.5675,114.245,'汉江下游，与襄阳比较流域嵌套。'),
 ('rhine-koblenz','莱茵河 · 科布伦茨','欧洲 / 德国',50.36,7.605,'摩泽尔河汇入附近。'),
 ('rhine-bonn','莱茵河 · 波恩','欧洲 / 德国',50.735,7.11,'与科布伦茨比较新增汇水范围。'),
 ('mississippi','密西西比河 · 维克斯堡','北美洲 / 美国',32.35,-90.905,'大陆尺度的支流水系联系。'),
 ('amazon','亚马孙河 · 奥比杜斯','南美洲 / 巴西',-1.93,-55.51,'观察大流域与跨区域来水。'),
 ('nile','尼罗河 · 阿斯旺','非洲 / 埃及',24.09,32.89,'干旱地区的河流，其上游来自哪里？'),
 ('murray','墨累河 · 斯旺希尔','大洋洲 / 澳大利亚',-35.335,143.565,'澳大利亚东南部的河流联系。')
]
def main():
 p=argparse.ArgumentParser();p.add_argument('--direct',action='store_true');a=p.parse_args()
 s=requests.Session();s.trust_env=not a.direct
 raw=ROOT/'data/raw';raw.mkdir(parents=True,exist_ok=True)
 for id,name,region,lat,lng,note in POINTS:
  for kind in ['watershed','upstream_rivers']:
   target=raw/f'{id}-{kind}.geojson';meta=raw/f'{id}-{kind}.meta.json'
   if target.exists() and meta.exists() and json.loads(meta.read_text(encoding='utf-8'))['params']['lat']==lat and json.loads(meta.read_text(encoding='utf-8'))['params']['lng']==lng: print('cached',target.name,flush=True);continue
   if target.exists():
    archive=raw/'rejected';archive.mkdir(exist_ok=True)
    target.replace(archive/target.name)
    if meta.exists():meta.replace(archive/meta.name)
   params=dict(lat=lat,lng=lng,precision='low',simplify='false',beautify='false')
   url=f'https://mghydro.com/app/{kind}_api';t=time.perf_counter()
   record=dict(source=url,params=params,fetched_at=datetime.datetime.now(datetime.timezone.utc).isoformat())
   try:
    r=s.get(url,params=params,timeout=(20,180));record.update(status=r.status_code,seconds=round(time.perf_counter()-t,3),bytes=len(r.content),headers=dict(r.headers),url=r.url)
    r.raise_for_status();g=r.json()
    assert g.get('type')=='FeatureCollection' and g.get('features'), 'empty/invalid collection'
    allowed=['Polygon','MultiPolygon'] if kind=='watershed' else ['LineString','MultiLineString']
    assert all(f['geometry']['type'] in allowed for f in g['features'])
    target.write_bytes(r.content);record['sha256']=hashlib.sha256(r.content).hexdigest();record['feature_count']=len(g['features']);record['properties_sample']=g['features'][0]['properties']
    meta.write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf-8');print(id,kind,record['status'],record['bytes'],record['seconds'],record['properties_sample'],flush=True)
   except Exception as e:
    record['error']=str(e);(raw/f'{id}-{kind}.error.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf-8');print('FAILED',id,kind,str(e),flush=True)
   time.sleep(3)
 (ROOT/'data/candidates.json').write_text(json.dumps([dict(id=p[0],name=p[1],region=p[2],lat=p[3],lng=p[4],note=p[5]) for p in POINTS],ensure_ascii=False,indent=2),encoding='utf-8')
if __name__=='__main__':main()
