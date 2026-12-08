import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {booleanPointInPolygon, point} from '@turf/turf';

const read = path => JSON.parse(
  fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8')
);

test('world watershed overview contains only verified named catchments', () => {
  const manifest = read('public/data/manifest.json');
  const overview = read('public/data/basins/world.geojson');
  const metadata = read('public/data/basins/metadata.json');
  const expected = [
    ['han-wuhan', '汉江流域'],
    ['rhine-bonn', '莱茵河流域'],
    ['mississippi', '密西西比河流域'],
    ['amazon', '亚马孙河流域'],
    ['nile', '尼罗河流域'],
    ['murray', '墨累河流域'],
  ];

  assert.equal(overview.type, 'FeatureCollection');
  assert.equal(overview.features.length, expected.length);
  assert.deepEqual(
    overview.features.map(feature => [
      feature.properties.source_id,
      feature.properties.name,
    ]),
    expected,
  );
  assert.equal(metadata.features.length, expected.length);
  assert.match(metadata.coverage, /not global coverage/i);

  for (const feature of overview.features) {
    const preset = manifest.find(item => item.id === feature.properties.source_id);
    assert(preset, feature.properties.source_id);
    assert.equal(feature.properties.area_km2, preset.area_km2);
    assert.equal(feature.properties.source, preset.source);
    assert.equal(feature.properties.fetched_at, preset.fetched_at);
    assert.equal(feature.properties.display_simplification_m, 12000);
    assert.match(feature.properties.source_sha256, /^[a-f0-9]{64}$/);
    assert(
      booleanPointInPolygon(
        point(feature.properties.label_point),
        feature,
      ),
      `${feature.properties.name} label must lie within its display geometry`,
    );
  }
});

test('world overview simplification is display-only and preserves stated area', () => {
  const metadata = read('public/data/basins/metadata.json');
  for (const item of metadata.features) {
    const relativeDifference =
      Math.abs(item.display_area_km2 - item.original_area_km2)
      / item.original_area_km2;
    assert(relativeDifference < 0.01, item.id);
  }
});
