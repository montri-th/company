/**
 * 0.4.0 · the open place drawn the family's way (Office, Hospital): the area colour gives way to the buildings at
 * building zoom, the other places step back to quiet dots, and the place layers sit where the massing expects them.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {installLayers, quietPins, LAYERS, SOURCES, FILL_MAX_ZOOM, BUILDING_CLOSE} from '../js/maplayers.js';
import {CITY_MIN_ZOOM} from '../js/massing.js';
import {readText} from './helpers.js';

function fakeMap() {
  const layers = new Map(), sources = new Map(), images = new Set(), paint = new Map();
  return {
    layers, sources, paint,
    getLayer: id => layers.get(id),
    addLayer: (l, before) => { layers.set(l.id, {...l, before}); },
    addSource: (id, s) => { sources.set(id, s); },
    getSource: id => sources.get(id),
    hasImage: id => images.has(id),
    addImage: id => { images.add(id); },
    setPaintProperty: (id, k, v) => { paint.set(`${id}|${k}`, v); },
  };
}

test('area fills end at FILL_MAX_ZOOM (Office 14.5); the place layers start before it', () => {
  const map = fakeMap();
  installLayers(map, {provinces: null, buildings: {pins: {type: 'FeatureCollection', features: []}, areas: {type: 'FeatureCollection', features: []}}});
  assert.equal(FILL_MAX_ZOOM, 14.5);
  for (const id of [LAYERS.provinceFill, LAYERS.provinceHatch, LAYERS.unitFill, LAYERS.unitHatch]) assert.equal(map.layers.get(id).maxzoom, FILL_MAX_ZOOM, id);
  for (const id of [LAYERS.buildingPins, LAYERS.buildingArea]) assert.ok(map.layers.get(id).minzoom < FILL_MAX_ZOOM, id);
  assert.ok(SOURCES.buildingPins && SOURCES.buildingAreas);
  // 0.3.0's own footprint extrusion is gone: the buildings are the massing's.
  assert.equal([...map.layers.values()].filter(l => l.type === 'fill-extrusion' && /building/.test(l.id)).length, 0);
  // the area columns give way where the city's buildings start
  assert.equal(BUILDING_CLOSE, CITY_MIN_ZOOM);
});

test('focus + quiet: with a place open the other pins are grey (--text-muted) and smaller; closing restores them', () => {
  const map = fakeMap();
  installLayers(map, {provinces: null});
  quietPins(map, 'SC-001245');
  const color = map.paint.get(`${LAYERS.buildingPins}|circle-color`);
  assert.equal(color[0], 'case');
  assert.deepEqual(color[1], ['==', ['get', 'id'], 'SC-001245']);
  assert.deepEqual(color[2], ['get', 'fill']);
  assert.equal(typeof color[3], 'string');
  assert.deepEqual(map.paint.get(`${LAYERS.buildingPins}|circle-opacity`), ['case', ['==', ['get', 'id'], 'SC-001245'], 1, 0.6]);
  quietPins(map, '');
  assert.deepEqual(map.paint.get(`${LAYERS.buildingPins}|circle-color`), ['get', 'fill']);
  assert.equal(map.paint.get(`${LAYERS.buildingPins}|circle-opacity`), 1);
});

test('the scene follows the family: massing, x-ray, join and two-point camera are wired, with the same colours as Office', () => {
  const app = readText('js/app.js');
  for (const name of ['installMassing', 'installVenueXray', 'joinBuildings', 'buildingsAtPoints', 'nearestBuilding', 'fitBuilding', 'twoPointBearing', 'createBuildingUnitStore'])
    assert.match(app, new RegExp(`\\b${name}\\(`), name);
  assert.match(app, /fill: cssVar\('--map-active-layer', '#347DA8'\), stroke: cssVar\('--map-selected-stroke', '#176B82'\)/);
  assert.match(app, /venue: cssVar\('--map-active-layer'\)/);
  // a place's drawn shape, in this order: outline (estate, campus) → research site → its point's building → the nearest
  const order = ['b.area?.ring', 'b.site?.pts', "j.byRow.get(`${b.id}#${i}`)", 'nearestBuilding(pieces'].map(s => app.indexOf(s));
  assert.ok(order.every(i => i > 0), JSON.stringify(order));
  assert.deepEqual([...order].sort((x, y) => x - y), order);
  // the city tier only in 3D, as Office
  assert.match(app, /city: state\.view3d, zoom:/);
  // 0.4.1: a place opened before the map loaded (live: the places file before the basemap) still gets its buildings
  const styleLoad = app.slice(app.indexOf("map.on('style.load'"), app.indexOf("map.on('load'"));
  assert.match(styleLoad, /installScene\(map\)[\s\S]*state\.loaded = true[\s\S]*refreshScene\(\)/);
});

test('0.4.2: crowded ramp ticks step aside; a dataset\u2019s own Thai source stays marked Thai on the English page', () => {
  const app = readText('js/app.js'), panel = readText('js/panel.js'), css = readText('styles.css');
  assert.match(app, /function spaceTicks\(root\)/);
  assert.match(app, /spaceTicks\(legend\);/);
  assert.match(css, /\.ramp-tick\.is-crowded \{ visibility: hidden; \}/);
  assert.match(panel, /<span lang="th" translate="no">\$\{esc\(x\)\}<\/span>/);
});
