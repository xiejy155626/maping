import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => JSON.parse(
  fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8')
);

test('world water basemap contains the complete Natural Earth river and lake display sets', () => {
  const rivers = read('public/data/world-water/rivers.geojson');
  const lakes = read('public/data/world-water/lakes.geojson');
  const metadata = read('public/data/world-water/metadata.json');

  assert.equal(rivers.type, 'FeatureCollection');
  assert.equal(lakes.type, 'FeatureCollection');
  assert.equal(rivers.features.length, 1201);
  assert.equal(lakes.features.length, 1355);
  assert.equal(metadata.resources.river.display_feature_count, 1201);
  assert.equal(metadata.resources.lake.display_feature_count, 1355);
  assert(rivers.features.every(feature => feature.properties.featurecla === 'River'));
  assert(rivers.features.every(feature =>
    ['LineString', 'MultiLineString'].includes(feature.geometry.type)
  ));
  assert(lakes.features.every(feature =>
    ['Polygon', 'MultiPolygon'].includes(feature.geometry.type)
  ));
  assert(rivers.features.some(feature => feature.properties.name));
  assert(lakes.features.some(feature => feature.properties.name));
});

test('world water basemap keeps provenance and display-only simplification metadata', () => {
  const metadata = read('public/data/world-water/metadata.json');
  for (const kind of ['river', 'lake']) {
    const item = metadata.resources[kind];
    assert.match(item.source_sha256, /^[a-f0-9]{64}$/);
    assert.equal(item.source_record.status, 200);
    assert.equal(item.source_record.sha256, item.source_sha256);
    assert.equal(item.display_simplification_degrees, 0.075);
    assert.equal(item.display_only, true);
    assert.equal(item.skipped_feature_count, 0);
  }
  assert.match(metadata.analysis_note, /Original water-body geometry/);
});

test('world water display bounds are valid longitude and latitude coordinates', () => {
  for (const path of [
    'public/data/world-water/rivers.geojson',
    'public/data/world-water/lakes.geojson',
  ]) {
    const collection = read(path);
    for (const feature of collection.features) {
      const [west, south, east, north] = feature.bbox;
      assert(west >= -180 && east <= 180 && south >= -90 && north <= 90);
      assert(west <= east && south <= north);
    }
  }
});
