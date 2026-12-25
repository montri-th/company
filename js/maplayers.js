/**
 * CityMETER · Company — the map's own layers and labels (from CityMETER · Administrative Area).
 *
 * Two outline sources: the 77 provinces (data/provinces.geojson, the family's file, promoted on `id`) and the
 * subdistricts of the open province (data/frames/{ABBR}.json, feature id = unit index). In 3D the same fills rise as
 * columns (fill-extrusion, height from feature-state `h`, colour unchanged, opacity 1). Fills take their colour from feature-state
 * (`fill`, a HEX of the measure's LDS family, the same HEX on both themes, opacity 1); a unit or a province with no
 * admitted record takes the EVID-05 no-data hatch, one outside a source's scope takes nothing. Fills sit above the
 * ground and under the basemap's water lines, roads and labels (js/shell/map-style.js DATA_FILL_BEFORE); outlines,
 * hover and selection are drawn above everything.
 *
 * Labels are HTML chips (MapLibre does not shape Thai marks; the family's chips, CityMETER · Tourism js/map-layers.js
 * installAreaLabels): provinces in the country view, the units of the open province from zoom UNIT_LABEL_MIN_ZOOM.
 */
import {DATA_FILL_BEFORE} from './shell/map-style.js';
import {LOOK} from './look.js';

export const SOURCES = Object.freeze({provinces: 'co-provinces', units: 'co-units', buildingAreas: 'co-building-areas', buildingPins: 'co-building-pins'});
export const LAYERS = Object.freeze({
  provinceFill: 'co-province-fill', provinceHatch: 'co-province-nodata', provinceLine: 'co-province-line', provinceHover: 'co-province-hover',
  provinceSelected: 'co-province-selected', unitFill: 'co-unit-fill', unitHatch: 'co-unit-nodata', unitLine: 'co-unit-line',
  unitHover: 'co-unit-hover', unitSelected: 'co-unit-selected', provinceColumns: 'co-province-3d', unitColumns: 'co-unit-3d',
  provinceSoft: 'co-province-soft', unitSoft: 'co-unit-soft',
  buildingArea: 'co-building-area', buildingPins: 'co-building-pin',
});
/** Places (0.2.0) appear as pins from this zoom; from BUILDING_CLOSE the area columns step aside for the city's 3D buildings. */
export const BUILDING_MIN_ZOOM = 12;
/** Area columns give way to the city's 3D buildings where the massing's city tier starts (js/massing.js CITY_MIN_ZOOM). */
export const BUILDING_CLOSE = 13;
/** Area fills end where the buildings take over (Office js/map-layers.js FILL_MAX_ZOOM): a place is read on the basemap, not on its area's colour. */
export const FILL_MAX_ZOOM = 14.5;
/** GeoJSON sources keep full precision up to the building camera's zoom (js/massing.js). */
export const GEOJSON_MAXZOOM = 24;
const HATCH = 'co-nodata-hatch';
export const UNIT_LABEL_MIN_ZOOM = 6.5;
const EMPTY = {type: 'FeatureCollection', features: []};

export function cssVar(name, fallback = '') {
  const value = typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

/** 135° hatch (EVID-05 no_data): data-no-data ground with border-emphasis strokes, 8 px tile (CityMETER · Tourism). */
export function hatchImage(ground = '#D5DAD6', stroke = '#7D877F', size = 8) {
  const parse = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [gr, gg, gb] = parse(ground), [sr, sg, sb] = parse(stroke);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const onLine = ((x + y) % size) < 1.5;
    const o = (y * size + x) * 4;
    data[o] = onLine ? sr : gr; data[o + 1] = onLine ? sg : gg; data[o + 2] = onLine ? sb : gb; data[o + 3] = 255;
  }
  return {width: size, height: size, data};
}

const fs = (key, on, off) => ['case', ['boolean', ['feature-state', key], false], on, off];

/** Add the sources and layers to a loaded style (called again after every theme change). */
export function installLayers(map, {provinces, buildings = null}) {
  const before = map.getLayer(DATA_FILL_BEFORE) ? DATA_FILL_BEFORE : undefined;
  if (!map.hasImage(HATCH)) map.addImage(HATCH, hatchImage(cssVar('--data-no-data', '#D5DAD6'), cssVar('--data-zero-outline', '#7D877F')));
  map.addSource(SOURCES.provinces, {type: 'geojson', data: provinces || EMPTY, promoteId: 'id'});
  map.addSource(SOURCES.units, {type: 'geojson', data: EMPTY, maxzoom: 16});
  const line = cssVar('--border-emphasis', '#7D877F'), hover = cssVar('--map-hover-stroke', '#347DA8'), selected = cssVar('--map-selected-stroke', '#176B82');
  const ink = cssVar('--text-primary', '#182327');
  map.addLayer({id: LAYERS.provinceFill, type: 'fill', source: SOURCES.provinces, maxzoom: FILL_MAX_ZOOM,
    paint: {'fill-color': ['coalesce', ['feature-state', 'fill'], 'rgba(0,0,0,0)'], 'fill-opacity': fs('filled', 1, 0)}}, before);
  map.addLayer({id: LAYERS.provinceHatch, type: 'fill', source: SOURCES.provinces, maxzoom: FILL_MAX_ZOOM,
    paint: {'fill-pattern': HATCH, 'fill-opacity': fs('nodata', 1, 0)}}, before);
  map.addLayer({id: LAYERS.unitFill, type: 'fill', source: SOURCES.units, maxzoom: FILL_MAX_ZOOM,
    paint: {'fill-color': ['coalesce', ['feature-state', 'fill'], 'rgba(0,0,0,0)'], 'fill-opacity': fs('filled', 1, 0)}}, before);
  map.addLayer({id: LAYERS.unitHatch, type: 'fill', source: SOURCES.units, maxzoom: FILL_MAX_ZOOM,
    paint: {'fill-pattern': HATCH, 'fill-opacity': fs('nodata', 1, 0)}}, before);
  const column = source => ({type: 'fill-extrusion', source, layout: {visibility: 'none'},
    paint: {'fill-extrusion-color': ['coalesce', ['feature-state', 'fill'], 'rgba(0,0,0,0)'], 'fill-extrusion-height': ['coalesce', ['feature-state', 'h'], 0],
      'fill-extrusion-base': 0, 'fill-extrusion-opacity': LOOK.place.opacity, 'fill-extrusion-vertical-gradient': true}});
  map.addLayer({id: LAYERS.provinceColumns, ...column(SOURCES.provinces)});
  map.addLayer({id: LAYERS.unitColumns, ...column(SOURCES.units)});
  map.addLayer({id: LAYERS.unitLine, type: 'line', source: SOURCES.units,
    paint: {'line-color': line, 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.4, 10, 0.8, 14, 1.4], 'line-opacity': 0.9}});
  map.addLayer({id: LAYERS.provinceLine, type: 'line', source: SOURCES.provinces,
    paint: {'line-color': fs('open', ink, line), 'line-width': ['interpolate', ['linear'], ['zoom'], 4, fs('open', 1.6, 0.5), 9, fs('open', 2.6, 1.1), 14, fs('open', 3.6, 1.6)]}});
  // 0.6.0 · EVID-05 `suppressed` (a percentage withheld under its base, js/trend-data.js PCT_MIN_BASE): the soft
  // surface as the fill (set by the page) with a dashed emphasis line, never a class of the scale.
  const dashed = source => ({type: 'line', source, maxzoom: FILL_MAX_ZOOM,
    paint: {'line-color': line, 'line-width': 1.4, 'line-dasharray': [2.5, 2], 'line-opacity': fs('soft', 1, 0)}});
  map.addLayer({id: LAYERS.unitSoft, ...dashed(SOURCES.units)});
  map.addLayer({id: LAYERS.provinceSoft, ...dashed(SOURCES.provinces)});
  map.addLayer({id: LAYERS.provinceHover, type: 'line', source: SOURCES.provinces,
    paint: {'line-color': hover, 'line-width': 2.4, 'line-opacity': fs('hover', 1, 0)}});
  map.addLayer({id: LAYERS.unitHover, type: 'line', source: SOURCES.units,
    paint: {'line-color': hover, 'line-width': 2.6, 'line-opacity': fs('hover', 1, 0)}});
  map.addLayer({id: LAYERS.provinceSelected, type: 'line', source: SOURCES.provinces,
    paint: {'line-color': selected, 'line-width': 3, 'line-opacity': fs('selected', 1, 0)}});
  map.addLayer({id: LAYERS.unitSelected, type: 'line', source: SOURCES.units,
    paint: {'line-color': selected, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.6, 14, 4.2], 'line-opacity': fs('selected', 1, 0)}});
  // Places of the building links (0.4.0): a pin at each place's point in the colour of its count (the LDS `count`
  // family, 41 samples); the outline of an industrial estate or a campus. The buildings themselves are the family's
  // massing (js/massing.js), drawn round the open place.
  map.addSource(SOURCES.buildingAreas, {type: 'geojson', data: buildings?.areas || EMPTY, promoteId: 'id', maxzoom: GEOJSON_MAXZOOM});
  map.addSource(SOURCES.buildingPins, {type: 'geojson', data: buildings?.pins || EMPTY, promoteId: 'id', maxzoom: GEOJSON_MAXZOOM});
  map.addLayer({id: LAYERS.buildingArea, type: 'line', source: SOURCES.buildingAreas, minzoom: BUILDING_MIN_ZOOM,
    paint: {'line-color': fs('selected', selected, line), 'line-width': fs('selected', 3, 1.4), 'line-dasharray': [2, 1.5], 'line-opacity': fs('selected', 1, 0.8)}});
  map.addLayer({id: LAYERS.buildingPins, type: 'circle', source: SOURCES.buildingPins, minzoom: BUILDING_MIN_ZOOM,
    paint: {'circle-color': ['get', 'fill'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 4, 16, 8],
      'circle-stroke-color': fs('selected', selected, ink), 'circle-stroke-width': fs('selected', 3, 1.4)}});
}

/**
 * Focus + quiet (CityMETER map 01 §1.1, Office js/pins.js context dots): with a place open, the other places step back
 * to small grey dots (--text-muted) and only the open place keeps its colour; with none open, every pin has its own.
 */
export function quietPins(map, openId = '') {
  if (!map.getLayer(LAYERS.buildingPins)) return;
  const muted = cssVar('--text-muted', '#7B877D'), ink = cssVar('--text-primary', '#182327'), selected = cssVar('--map-selected-stroke', '#176B82');
  const open = openId ? ['==', ['get', 'id'], openId] : false;
  map.setPaintProperty(LAYERS.buildingPins, 'circle-color', openId ? ['case', open, ['get', 'fill'], muted] : ['get', 'fill']);
  map.setPaintProperty(LAYERS.buildingPins, 'circle-radius', openId ? ['interpolate', ['linear'], ['zoom'], 12, ['case', open, 4, 2.5], 16, ['case', open, 8, 4]] : ['interpolate', ['linear'], ['zoom'], 12, 4, 16, 8]);
  map.setPaintProperty(LAYERS.buildingPins, 'circle-stroke-color', openId ? ['case', open, selected, muted] : fs('selected', selected, ink));
  map.setPaintProperty(LAYERS.buildingPins, 'circle-stroke-width', openId ? ['case', open, 3, 0.8] : fs('selected', 3, 1.4));
  map.setPaintProperty(LAYERS.buildingPins, 'circle-opacity', openId ? ['case', open, 1, 0.6] : 1);
}

/** The places on the map: {pins, areas} as GeoJSON (feature id and property `id` = the place's id). */
export function setBuildings(map, buildings) {
  map.getSource(SOURCES.buildingAreas)?.setData(buildings?.areas || EMPTY);
  map.getSource(SOURCES.buildingPins)?.setData(buildings?.pins || EMPTY);
}

/** Replace the units on the map with one province's outlines (or none). */
export function setUnitOutlines(map, collection) {
  map.getSource(SOURCES.units)?.setData(collection || EMPTY);
}

/**
 * Paint states. `fills`: Map id → {fill: HEX | null, nodata: bool, soft: bool, h}. Every feature not listed is cleared.
 * Province ids are production codes (strings); unit ids are unit indexes (numbers). `soft` (0.6.0) marks an area whose
 * value is withheld under its threshold: its fill is the soft surface and its outline the dashed line.
 */
export function paintStates(map, source, ids, fills) {
  if (!map.getSource(source)) return;
  for (const id of ids) {
    const f = fills.get(id);
    map.setFeatureState({source, id}, {fill: f?.fill || null, filled: Boolean(f?.fill), nodata: Boolean(f?.nodata), soft: Boolean(f?.soft), h: f?.h || 0});
  }
}

/** 3D: the columns replace the flat fills of the level on screen (provinces in the country view, subdistricts inside a
 *  province); 2D: the reverse. A fill-extrusion cannot be transparent per feature, so the columns of the level that is
 *  not on screen are hidden, never drawn with an empty colour (it would render black). */
export function setColumns(map, on, country = true) {
  const vis = (id, v) => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'); };
  vis(LAYERS.provinceColumns, on && country); vis(LAYERS.unitColumns, on && !country);
  vis(LAYERS.provinceFill, !(on && country)); vis(LAYERS.unitFill, !(on && !country));
}

/** One feature-state flag on exactly one feature of a source (hover, selected, open); null clears it. */
export function flag(map, source, key, id, previous) {
  if (!map.getSource(source)) return;
  if (previous != null && previous !== id) map.setFeatureState({source, id: previous}, {[key]: false});
  if (id != null) map.setFeatureState({source, id}, {[key]: true});
}

/**
 * HTML chips over the map, laid out on every move: a chip that would cover another chip, the toolbar, the legend or
 * the map's own controls is not shown (CityMETER · Tourism js/map-layers.js installAreaLabels, the same rules).
 */
export function installAreaLabels(map, container, {onSelect, reservedBottom = () => 0, className = 'neighborhood-label', hostId = 'area-labels', hostLabel = 'พื้นที่บนแผนที่', minZoom = 0, maxZoom = Infinity, verb = 'กดเพื่อสำรวจ', maxLabels = 40, avoid = ''} = {}) {
  const host = document.createElement('div');
  host.id = hostId;
  host.className = 'area-labels';
  host.setAttribute('aria-label', hostLabel);
  container.append(host);
  let labels = [], frame = 0;
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  function layout() {
    const width = container.clientWidth, height = container.clientHeight - reservedBottom();
    const panel = container.closest('.map-panel'), rect = container.getBoundingClientRect();
    const chrome = [...panel.querySelectorAll(`.map-toolbar, .map-legend, .map-status, .map-aha, .maplibregl-ctrl-top-right${avoid ? `, ${avoid}` : ''}`)]
      .filter(e => e.offsetWidth && e.offsetHeight)
      .map(e => { const b = e.getBoundingClientRect(); return {left: b.left - rect.left - 4, right: b.right - rect.left + 4, top: b.top - rect.top - 4, bottom: b.bottom - rect.top + 4}; });
    const placed = [];
    const zoom = map.getZoom();
    const inWindow = zoom >= minZoom && zoom < maxZoom;
    let shown = 0;
    for (const e of labels) {
      const p = map.project(e.center);
      e.button.hidden = !(e.visible && inWindow && shown < maxLabels && p.x > 0 && p.x < width && p.y > 48 && p.y < height);
      if (e.button.hidden) continue;
      if (!e.size) e.size = {w: e.button.offsetWidth, h: e.button.offsetHeight};
      const {w, h} = e.size;
      let position = null;
      for (const [dx, dy] of [[0, 0], [0, -24], [0, 24], [-34, 0], [34, 0]]) {
        const x = p.x + dx, y = p.y + dy;
        const box = {left: x - w / 2 - 4, right: x + w / 2 + 4, top: y - h / 2 - 3, bottom: y + h / 2 + 3};
        if (box.left < 4 || box.right > width - 4 || box.top < 48 || box.bottom > height || placed.some(b => overlaps(box, b)) || chrome.some(b => overlaps(box, b))) continue;
        position = {x, y, box};
        break;
      }
      e.button.hidden = !position;
      if (position) { e.button.style.left = `${position.x}px`; e.button.style.top = `${position.y}px`; placed.push(position.box); shown++; }
    }
  }
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); };

  /** items: [{id, name, value, title, state, quiet, selected, swatch?, center:[lng,lat]}] in priority order. */
  function update(items, {visible = true} = {}) {
    host.replaceChildren();
    labels = [];
    for (const a of items) {
      if (!Array.isArray(a.center)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `area-label ${className} is-${a.state || 'measured'}${a.selected ? ' is-selected' : ''}${a.quiet ? ' is-quiet' : ''}`;
      button.innerHTML = '<span class="label-name"></span><span class="label-count data-number" aria-hidden="true"></span>';
      button.querySelector('.label-name').textContent = a.name;
      const count = button.querySelector('.label-count');
      if (a.value === '' || a.value == null) count.remove(); else count.textContent = a.value;
      if (a.lang) { button.lang = a.lang; button.setAttribute('translate', 'no'); }
      button.setAttribute('aria-label', `${a.title} ${verb}`);
      button.title = a.title;
      button.setAttribute('aria-pressed', String(Boolean(a.selected)));
      if (a.swatch) button.style.setProperty('--label-swatch', a.swatch);
      else button.classList.add('no-swatch');
      button.onclick = () => onSelect?.(a.id);
      host.append(button);
      labels.push({button, center: a.center, visible});
    }
    schedule();
  }
  map.on('move', schedule);
  map.on('resize', schedule);
  return {update, layout: schedule, dispose() { cancelAnimationFrame(frame); map.off('move', schedule); map.off('resize', schedule); host.remove(); }};
}
