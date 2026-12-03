import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {validate,orderStages} from '../src/data.ts';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const manifest=read('public/data/manifest.json');
test('eight real presets, cached provenance hashes and aligned data',()=>{
 assert.equal(manifest.length,8);
 for(const p of manifest){
  assert(p.lng>=-180&&p.lng<=180&&p.lat>=-60&&p.lat<=85);
  assert(p.area_km2>50000);assert(p.distance_to_network_m<3000);assert(p.river_within_buffer_ratio>.90);
  for(const kind of ['watershed','upstream_rivers']){
   const meta=read(`data/raw/${p.id}-${kind}.meta.json`),bytes=fs.readFileSync(new URL(`../data/raw/${p.id}-${kind}.geojson`,import.meta.url));
   assert.equal(createHash('sha256').update(bytes).digest('hex'),meta.sha256);assert.equal(meta.status,200);assert.equal(meta.params.lat,p.lat);assert.equal(meta.params.lng,p.lng);
   validate(JSON.parse(bytes),kind==='watershed'?'watershed':'rivers');
  }
 }
});
test('all 36 pairings conserve area with consistent km² units',()=>{
 const report=read('data/validation.json');assert.equal(Object.keys(report.comparisons).length,36);
 for(const [key,c]of Object.entries(report.comparisons)){
  const [a,b]=key.split('__'),pa=manifest.find(p=>p.id===a),pb=manifest.find(p=>p.id===b);
  assert(Math.abs(c.intersection+c.a_only-pa.area_km2)<.01);assert(Math.abs(c.intersection+c.b_only-pb.area_km2)<.01);
  assert(c.intersection>=0&&c.a_only>=0&&c.b_only>=0);
 }
});
test('upstream Han and Rhine basins are subsets, unrelated continents are disjoint',()=>{
 const pairs=read('data/validation.json').comparisons;
 assert(pairs['han-xiangyang__han-wuhan'].a_only<.01);
 assert(pairs['rhine-koblenz__rhine-bonn'].a_only<.01);
 assert.equal(pairs['han-wuhan__amazon'].intersection,0);
});
test('empty/error/non-GeoJSON responses cannot masquerade as results',()=>{
 for(const g of [null,{},'',{type:'FeatureCollection',features:[]},{type:'FeatureCollection',features:[{geometry:{type:'Point',coordinates:[0,0]}}]}])assert.throws(()=>validate(g,'watershed'));
 assert.throws(()=>validate({type:'FeatureCollection',features:[{geometry:{type:'Polygon',coordinates:[]}}]},'watershed'));
 assert.throws(()=>validate({type:'FeatureCollection',features:[{geometry:{type:'LineString',coordinates:[[200,30],[201,31]]}}]},'rivers'));
});
test('animation reveals deterministic complete Strahler groups, including disconnected reaches',()=>{
 const g=read('public/data/han-wuhan.json').rivers;
 assert.equal(orderStages(g,0).features.length,0);assert.equal(orderStages(g,1).features.length,g.features.length);
 const half=orderStages(g,.5);const ranks=new Set(half.features.map(f=>f.properties.sorder));
 assert(half.features.length>0&&half.features.length<g.features.length);
 assert.deepEqual(half.features,g.features.filter(f=>ranks.has(f.properties.sorder)));
});
test('NASA fallback contains real georeferenced cached JPEG responses for river and lake cases',()=>{
 const images=read('public/data/basemaps/manifest.json');assert(Object.keys(images).length>=9);
 for(const [id,p]of Object.entries(images)){
  assert.equal(new URL(p.source).hostname,'gibs.earthdata.nasa.gov');assert.equal(p.params.SRS,'EPSG:3857');assert.equal(p.status,200);
  const bytes=fs.readFileSync(new URL('../public/'+p.file,import.meta.url));assert.equal(bytes[0],255);assert.equal(bytes[1],216);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256);
  if(id!=='world'){const point=manifest.find(x=>x.id===id);const coords=point?[point.lng,point.lat]:read('public/data/water/index.json').items.find(x=>x.id===id).coordinates;assert(coords[1]>=p.bounds[0][0]&&coords[1]<=p.bounds[1][0]&&coords[0]>=p.bounds[0][1]&&coords[0]<=p.bounds[1][1]);}
 }
});
