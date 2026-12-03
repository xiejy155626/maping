import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const data=read('public/data/admin1/index.json');
test('ADM1 analysis has complete local water coverage and excludes unsupported China boundary products',()=>{
 const water=read('public/data/water/index.json');
 assert(Object.keys(data.regions).length>3500);assert.equal(Object.values(data.regions).filter(r=>r.code==='GBR').length,4);assert.equal(Object.values(data.regions).filter(r=>r.code==='FRA').length,18);
 for(const r of Object.values(data.regions)){assert(!['CHN','HKG','MAC','TWN'].includes(r.code));assert(r.name&&r.country);}
 for(const w of water.items){const item=data.items[w.id];assert(item, w.id);for(const id of item.regions)assert(data.regions[id]);}
 for(const p of read('public/data/manifest.json'))assert(data.items[p.id]);
});
test('shared Lake Geneva is associated with Swiss and French regions, not inferred from its single label point',()=>{
 const regions=data.items['lake-Q6403'].regions.map(id=>data.regions[id]);
 assert(regions.some(r=>r.code==='CHE'));assert(regions.some(r=>r.code==='FRA'));
 assert(regions.length>=3);assert(data.items['lake-Q6403'].minor_contacts.includes('CHE-165'));assert(regions.some(r=>r.original_name==='Auvergne-Rhône-Alpes'));assert.equal(data.items['lake-Q6403'].scope,'湖面相交');
 assert(data.items['lake-Q5513'].regions.every(id=>data.regions[id].code==='RUS'));
});
test('upstream Rhine administrative coverage stays within its downstream basin, and Han references are explicitly separate',()=>{
 const up=data.items['rhine-koblenz'],down=data.items['rhine-bonn'];
 assert(up.regions.length>0);assert(up.regions.every(id=>down.regions.includes(id)));
 assert.equal(data.items['han-wuhan'].excluded_china,true);
 assert.equal(data.items['han-wuhan'].regions.length,0);
 assert.deepEqual(data.han_reference.mainstem,['陕西省','湖北省']);assert.equal(data.han_reference.basin.length,6);
 assert(data.han_reference.note.includes('不是当前出口'));
});
test('original administrative download is hash verified and display resources carry only ADM1/internal boundaries',()=>{
 const meta=read('data/admin1/source.json');const raw=fs.readFileSync(new URL('../data/admin1/ne_10m_admin_1_states_provinces.zip',import.meta.url));
 assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),meta.sha256);assert.equal(raw.length,meta.bytes);
 assert(read('public/data/admin1/internal.geojson').features.every(f=>f.properties.role==='internal-adm1-only'));
 assert.equal(data.display_simplification_m,800);assert(data.method.includes('No buffer'));
});
