import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {area} from '@turf/turf';
import {prepareSearch,searchPrepared,searchPresets} from '../src/waterSearch.ts';
import {labelInView,containsPoint,intersectsBounds} from '../src/mapLabels.ts';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
test('encoded static payloads exactly preserve JSON and content-addressed cache keys',()=>{
 const files=read('src/compressedData.json');assert(Object.keys(files).length>300);
 for(const [p,hash] of Object.entries(files)){const raw=fs.readFileSync(new URL('../public/'+p,import.meta.url)),packed=fs.readFileSync(new URL('../public/'+p+'.gz',import.meta.url));assert(zlib.gunzipSync(packed).equals(raw),p);assert.equal(crypto.createHash('sha256').update(raw).digest('hex').slice(0,16),hash);}
});
test('lean precomputed search retains multilingual results and starts without promoted locations',()=>{
 const items=read('public/data/water/search.json').items,index=prepareSearch(items);
 assert.equal(items.length,1789);assert.deepEqual(searchPrepared(index,''),[]);
 assert.equal(searchPrepared(index,'萊芒湖')[0].id,'lake-Q6403');assert.equal(searchPrepared(index,'Rhine','river')[0].kind,'river');
 const outlets=read('public/data/manifest.json');assert(searchPresets(outlets,'Rhine').length>=2);assert.equal(searchPresets(outlets,'武汉')[0].id,'han-wuhan');assert.deepEqual(searchPresets(outlets,''),[]);
});
test('display tiling conserves a province split across multiple tiles and does not add boundary point markers',()=>{
 const catalog=read('public/data/admin1/view/tiles.json'),source=read('public/data/admin1/regions.geojson');
 const original=source.features.find(f=>f.properties.original_name==='California');assert(original);
 let sum=0,count=0;
 for(const t of catalog.tiles){for(const f of read('public/'+t.file).features){if(f.properties.role==='internal-adm1-only'){assert(['LineString','MultiLineString'].includes(f.geometry.type));continue;}if(f.properties.id===original.properties.id){sum+=area(f);count++;}}}
 assert(count>=2);assert(Math.abs(sum-area(original))/area(original)<.002);
 const report=read('data/client-performance.json');assert(report.search_transfer_bytes<report.search_before_bytes/4);assert(report.admin_overview_transfer_bytes<report.admin_previous_initial_bytes/10);
});
test('viewport labels stay inside visible polygon surfaces and respect holes',()=>{
 const feature={type:'Feature',bbox:[0,0,10,10],properties:{label:[1,1]},geometry:{type:'Polygon',coordinates:[[[0,0],[10,0],[10,10],[0,10],[0,0]],[[4,4],[6,4],[6,6],[4,6],[4,4]]]}};
 const p=labelInView(feature,[7,7,9,9]);assert(p);assert(containsPoint(feature.geometry,p));assert(p[0]>=7&&p[1]>=7);assert.equal(labelInView(feature,[4.2,4.2,5.8,5.8]),null);assert(!intersectsBounds([0,0,10,10],[10,0,20,10]));
});
