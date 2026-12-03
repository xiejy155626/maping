import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {distanceKm,direction,nearestPlaces,boundsOf} from '../src/places.ts';
import {hasMissingChinaBoundary} from '../src/adminCoverage.ts';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
test('place references use genuine WGS84 point records without political ownership fields',()=>{
 const d=read('public/data/places/cities.json');assert(d.items.length>7000);assert.equal(d.crs,'WGS84');assert(d.items.some(p=>p.name==='九江'));
 for(const p of d.items){assert(p.id&&p.name);assert(Math.abs(p.coordinates[0])<=180&&Math.abs(p.coordinates[1])<=90);assert(!('country'in p)&&!('population'in p));assert(['country','admin1','admin1-region',null,undefined].includes(p.capital_level));}
 assert(d.items.some(p=>p.capital_level==='country'));assert(d.items.some(p=>p.capital_level==='admin1'));
});
test('Poyang lake can be located using real nearby cities and its teaching province boundary',()=>{
 const c=read('public/data/water/index.json').items.find(i=>i.original_name==='Poyang Hu');assert(c);const near=nearestPlaces(read('public/data/places/cities.json').items,c.coordinates);
 assert(near.some(n=>n.place.name==='九江'));assert(near.some(n=>n.place.name==='南昌'));assert(near.every(n=>n.distance>=0&&n.distance<200));assert(!hasMissingChinaBoundary(c.id));
 const admin=read('public/data/admin1/index.json');assert(admin.items[c.id].regions.includes('CHN-360000'));assert.equal(admin.items[c.id].china_source_status.includes('teaching reference only'),true);
});
test('great-circle distances, city bearings and geometry envelopes have consistent units',()=>{
 assert.equal(distanceKm([0,0],[0,0]),0);assert(Math.abs(distanceKm([0,0],[1,0])-111.195)<.01);assert.equal(direction([0,0],[1,0]),'东');assert.equal(direction([0,0],[0,-1]),'南');
 assert.deepEqual(boundsOf({type:'FeatureCollection',features:[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:[[115,28],[117,30]]}}]}),[115,28,117,30]);
});
