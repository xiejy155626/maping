import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {area,bbox} from '@turf/turf';
import {searchWater,normalizeName} from '../src/waterSearch.ts';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const catalog=read('public/data/water/index.json');
test('global water catalog contains real named lakes and river-only geometry, not lake centreline',()=>{
 assert(catalog.counts.lake>500&&catalog.counts.river>1000);
 for(const item of catalog.items){assert(item.names.length>0);assert(item.coordinates.every(Number.isFinite));if(item.kind==='river')assert(item.feature_class.toLowerCase().includes('river'));}
});
test('Chinese variants and English accents find the same lake, and type filtering is respected',()=>{
 for(const q of ['日内瓦湖','Geneva','萊芒湖','莱芒湖'])assert.equal(searchWater(catalog.items,q,'lake')[0].id,'lake-Q6403');
 assert.equal(searchWater(catalog.items,'維多利亞湖','lake')[0].id,searchWater(catalog.items,'维多利亚湖','lake')[0].id);
 assert.equal(normalizeName('Rhône'),normalizeName('Rhone'));
 assert(searchWater(catalog.items,'Victoria','river').every(i=>i.kind==='river'));
});
test('three sourced lake inflow examples retain real geometries and distinguish surface area from catchment',()=>{
 const cases=catalog.items.filter(i=>i.inflow_names.length);assert.equal(cases.length,3);
 for(const item of cases){const d=read('public/'+item.file);assert(d.geometry.features.length>0&&d.inflows.features.length>0);assert.equal(d.inflows.features.length,d.inflow_evidence.length);const spherical=area(d.geometry)/1e6;assert(Math.abs(spherical-item.area_km2)/item.area_km2<.01);assert(item.area_km2>100);for(const f of d.inflows.features){assert.equal(f.properties.role,'documented_inflow');assert(f.properties.evidence_url.startsWith('https://'));assert(!f.properties.source.includes('source=Lake Centerline'));}}
 const geneva=read('public/'+cases.find(i=>i.id==='lake-Q6403').file);assert(bbox(geneva.inflows)[0]>6.7,'Geneva inflow must be eastern upper Rhone, not western outflow');
});
test('Yangtze trace uses the verified cached tributary network and ordered reveal grades',()=>{
 const river=read('public/data/water/river-Q5413.json');
 assert.equal(river.item.network_feature_count,2560);
 assert(river.item.network_source_url.startsWith('https://mghydro.com/app/upstream_rivers_api?'));
 const net=read('public/'+river.item.network_file);
 assert.equal(net.type,'FeatureCollection');assert.equal(net.features.length,2560);
 const grades=net.features.map(f=>Number(f.properties?.sorder));
 assert(grades.every(n=>Number.isInteger(n)&&n>=1));
 assert.equal(Math.max(...grades),8);
 assert(net.features.every(f=>['LineString','MultiLineString'].includes(f.geometry?.type)));
});
test('unknown names produce no invented local water body',()=>{assert.equal(searchWater(catalog.items,'不存在的水体xyz739184').length,0);});
