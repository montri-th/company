/**
 * CityMETER · Company — application orchestration (built on CityMETER · Administrative Area).
 *
 * Levels, one address (citymeter-shell js/shell/url.js, the production grammar):
 *   country      the 77 provinces, filled by the measure                                 (no `at`)
 *   province     its subdistricts (ตำบล; Bangkok: แขวง), filled by the measure           at=ABBR
 *   district     the same map framed on one district (อำเภอ/เขต)                          at=ABBR/D/<4 digits>
 *   subdistrict  one ตำบล/แขวง                                                           at=ABBR/S/<6 digits>
 *   a juristic person (n=company:<13 digits>): the provinces filled by its establishments
 * Colours: the LDS `count` family on 41 samples by rank among the areas on screen; 3D raises the same colours as columns.
 */
import {THAILAND, MIN_ZOOM, thailandShift} from './bounds.js';
import {registerDataNames, keepDataNames} from './lang.js';
import {decodeIndex, decodeCompanies, search, unitValue, valueOf} from './model.js';
import {MEASURES, DEFAULT_MEASURE, measureOf, nameOf, unitWord, L, isEnglish} from './measures.js';
import {renderCountry, renderProvince, renderDistrict, renderUnit, renderCompany, renderBuilding, buildingName, tableRows, renderTable, esc, num, provinceName, districtName, unitName} from './panel.js';
import {rampFor, rampLegendHTML} from './scales.js';
import {installLayers, setUnitOutlines, paintStates, flag, installAreaLabels, setColumns, setBuildings, SOURCES, LAYERS, BUILDING_CLOSE} from './maplayers.js';
import {CM_ATTRIBUTION} from './shell/building-units.js';
import {loadMapLibrary} from './shell/vendors.js';
import {buildMapStyle} from './shell/map-style.js';
import {guardRetainedTiles, guardElevationFreeze, mapBudget, budgetPixelRatio, watchContext} from './shell/maplibre-guard.js';
import {buildBreadcrumb, renderBreadcrumb} from './shell/breadcrumb.js';
import {createCodec, createNavigator} from './shell/url.js';
import {pageTitle} from './shell/title.js';

const $ = id => document.getElementById(id);
const RELEASE = (() => { try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; } })();
const V = RELEASE ? `?v=${RELEASE}` : '';
const THEME_KEY = 'citymeter-company-theme';
const PAGE_SIZE = 50;
const EN = isEnglish();
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobilePortrait = () => matchMedia('(max-width: 760px) and (orientation: portrait)').matches;

const state = {
  index: null, companies: null, companiesLoading: null, series: null, provincesGeo: null,
  measure: DEFAULT_MEASURE, level: 'country', province: '', district: '', unit: -1, company: null, companyId: '',
  frames: new Map(), framesLoading: new Map(), shownFrame: '',
  map: null, loaded: false, mapTheme: '', view3d: false, budget: mapBudget(),
  provinceLabels: null, unitLabels: null, hoverProvince: null, hoverUnit: null, selUnit: null, openProvince: null,
  tableOpen: false, page: 0, lastFit: '', legend: null, fills: {p: new Map(), u: new Map()},
  buildings: null, buildingsLoading: null, buildingId: '', buildingLabels: null, hoverBuilding: null, selBuilding: null, columnsClose: false,
};

/* ---------- address ---------- */
const nav = createNavigator(createCodec({
  dataset: 'company', levels: ['P', 'D', 'S'], place: {province: 'province', D: 'district', S: 'sub'}, items: {building: 'building'}, networks: {company: 'company'}, filters: [],
  provinceOf: (code, kind) => {
    if (!state.index) return '';
    if (kind === 'S') { const i = state.index.byCode.get(code); return i == null ? '' : state.index.units.p[i]; }
    if (kind === 'D') return state.index.districtByCode.get(code)?.p || '';
    return '';
  },
}), {onPop: own => { restore(own); update({fit: true, fromHistory: true}); }});

function ownParams() {
  const p = new URLSearchParams();
  if (state.province) p.set('province', state.province);
  if (state.level === 'district') p.set('district', state.district);
  if (state.level === 'unit') p.set('sub', state.index.units.code[state.unit]);
  if (state.companyId) p.set('company', state.companyId);
  if (state.buildingId) p.set('building', state.buildingId);
  if (state.measure !== DEFAULT_MEASURE) p.set('metric', state.measure);
  if (state.view3d) p.set('view3d', '1');
  if (state.tableOpen) p.set('view', 'table');
  return p;
}
const save = () => nav.commit(ownParams());

function restore(own) {
  const ix = state.index;
  const sub = own.get('sub'), dist = own.get('district');
  let unit = sub ? ix.byCode.get(sub) ?? -1 : -1;
  const d = !(unit >= 0) && dist ? ix.districtByCode.get(dist) : null;
  const province = unit >= 0 ? ix.units.p[unit] : d ? d.p : (ix.provinceById.has(own.get('province')) ? own.get('province') : '');
  state.unit = unit >= 0 ? unit : -1;
  state.district = unit >= 0 ? ix.units.d[unit] : d ? d.code : '';
  state.province = province;
  state.level = unit >= 0 ? 'unit' : d ? 'district' : province ? 'province' : 'country';
  const m = own.get('metric');
  state.measure = MEASURES.some(x => x.key === m) ? m : DEFAULT_MEASURE;
  state.view3d = own.get('view3d') === '1';
  state.tableOpen = own.get('view') === 'table';
  const co = own.get('company');
  state.companyId = /^\d{13}$/.test(co || '') && state.level === 'country' ? co : '';
  state.company = null;
  if (state.companyId) loadCompanies().then(() => { state.company = state.companies?.byId.get(state.companyId) || null; if (!state.company) state.companyId = ''; update(); });
  const building = own.get('building');
  // a venue id of any family dataset (SC-…, OFF-…, CMH-…, HOTEL-TAT-…, EST-IEAT-…, factory-reg:…, a uuid): checked against
  // data/buildings.json once it loads, never trusted as markup
  state.buildingId = building && /^[\w][\w:.-]{1,79}$/.test(building) ? building : '';
  if (state.buildingId) loadBuildings().then(b => {
    const x = b?.byId.get(state.buildingId);
    state.buildingId = x ? x.id : '';
    if (x && x.u >= 0 && state.level === 'country' && !state.company) { state.level = 'unit'; state.province = x.p; state.district = x.d; state.unit = x.u; }
    update();
    if (x) frameBuilding(x);
  });
  state.page = 0;
}

/* ---------- context ---------- */
const measure = () => measureOf(state.measure);
const ctx = () => ({index: state.index, measure: measure(), level: state.level, province: state.province, district: state.district, unit: state.unit,
  company: state.company, series: state.series, frame: state.frames.get(state.province) || null, frameReady: state.frames.has(state.province),
  buildings: state.buildings, companiesById: state.companies?.byId || null});
const openBuildingRecord = () => (state.buildingId && state.buildings ? state.buildings.byId.get(state.buildingId) || null : null);

/* ---------- theme ---------- */
const theme = () => document.documentElement.dataset.theme;
function applyTheme() {
  const value = $('theme').value;
  const next = value === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : value;
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, value); } catch {}
  if (state.map && next !== state.mapTheme) {
    state.loaded = false;
    state.mapTheme = next;
    state.map.setStyle(buildMapStyle(next), {diff: false});
  }
}

/* ---------- levels ---------- */
function go(level, {province = '', district = '', unit = -1} = {}) {
  state.level = level; state.province = province; state.district = district; state.unit = unit; state.page = 0;
  if (level !== 'country') { state.company = null; state.companyId = ''; }
  state.buildingId = '';
  update({fit: true});
  if (level !== 'country') openMobilePanel();
}
const openCountry = () => { state.company = null; state.companyId = ''; go('country'); };
function openProvince(id) { if (state.index.provinceById.has(id)) go('province', {province: id}); }
function openDistrict(code) {
  const d = state.index.districtByCode.get(code);
  if (d) go('district', {province: d.p, district: code});
}
function openUnit(i) {
  i = Number(i);
  if (!(i >= 0 && i < state.index.n)) return;
  go('unit', {province: state.index.units.p[i], district: state.index.units.d[i], unit: i});
}
async function openCompany(id) {
  await loadCompanies();
  const co = state.companies?.byId.get(String(id));
  if (!co) return;
  state.company = co; state.companyId = co.id; state.buildingId = '';
  state.level = 'country'; state.province = ''; state.district = ''; state.unit = -1; state.page = 0;
  update({fit: true});
  openMobilePanel();
  $('panel-view').scrollTop = 0;
}
function setMeasure(key) {
  if (!MEASURES.some(x => x.key === key)) return;
  state.measure = key; state.page = 0;
  $('measure').value = key;
  update();
}

/* ---------- render ---------- */
function update({fit = false, fromHistory = false} = {}) {
  const c = ctx();
  renderCrumbs();
  const view = $('panel-view');
  const building = openBuildingRecord();
  view.innerHTML = building ? renderBuilding(c, building)
    : state.company ? renderCompany(c, state.company)
    : state.level === 'unit' ? renderUnit(c, state.unit)
    : state.level === 'district' ? renderDistrict(c, state.district)
    : state.level === 'province' ? renderProvince(c, state.province) : renderCountry(c);
  $('measure').value = state.measure;
  $('measure').disabled = Boolean(state.company);
  renderTablePanel();
  document.title = pageTitle(building ? buildingName(building) : state.company ? state.company.n
    : state.level === 'unit' ? unitName(state.index, state.unit)
    : state.level === 'district' ? districtName(state.index.districtByCode.get(state.district))
    : state.level === 'province' ? provinceName(state.index.provinceById.get(state.province)) : 'Company');
  $('announcement').textContent = state.company ? state.company.n : `${state.level === 'country' ? L('ทั้งประเทศ', 'Thailand') : document.title} · ${nameOf(measure())}`;
  if (!fromHistory) save();
  if (state.level !== 'country') ensureFrame(state.province);
  if ((state.level !== 'country' || state.company) && !state.buildings) loadBuildings();
  paintMap({fit});
}
function renderCrumbs() {
  const ix = state.index;
  const sel = {province: state.province};
  if (state.level === 'district' || state.level === 'unit') {
    const d = ix.districtByCode.get(state.district);
    if (d) sel.area = {id: d.code, name: districtName(d), province: d.p};
  }
  if (state.level === 'unit') {
    const u = ix.units, i = state.unit, d = ix.districtByCode.get(u.d[i]);
    sel.sub = {id: u.code[i], name: unitName(ix, i), province: u.p[i], district: u.d[i], districtName: districtName(d)};
  }
  if (state.company) sel.network = {id: state.company.id, name: state.company.n};
  const b = openBuildingRecord();
  if (b) sel.site = {id: b.id, name: buildingName(b), province: state.province};
  const crumbs = buildBreadcrumb(sel, {dataset: 'company', provinceByCode: code => {
    const q = ix.provinceById.get(code);
    return q ? {code: q.id, th: provinceName(q)} : null;
  }, areaWord: code => (code === 'BKK' ? L('เขต', '') : L('อำเภอ', '')), subWord: code => (code === 'BKK' ? L('แขวง', '') : L('ตำบล', ''))});
  if (EN) crumbs[0].label = 'Thailand';
  $('crumbs').innerHTML = renderBreadcrumb(crumbs);
  // A juristic person's or a building's registered Thai name stays Thai on the English page (never machine-translated).
  if (EN) for (const e of $('crumbs').querySelectorAll('[data-action="crumb-network"], [data-action="crumb-site"], .crumb-current')) if (/[\u0E00-\u0E7F]/.test(e.textContent)) { e.lang = 'th'; e.setAttribute('translate', 'no'); }
}

/* ---------- table ---------- */
function renderTablePanel() {
  const results = $('results');
  results.hidden = !state.tableOpen;
  $('open-table').setAttribute('aria-expanded', String(state.tableOpen));
  if (!state.tableOpen) return;
  const c = ctx();
  const rows = tableRows(c);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  state.page = Math.min(state.page, pages - 1);
  const m = measure();
  $('results-title').textContent = state.company ? state.company.n
    : state.level === 'country' ? L('77 จังหวัด', '77 provinces')
    : state.level === 'province' ? `${provinceName(state.index.provinceById.get(state.province))} · ${L(state.province === 'BKK' ? 'แขวง' : 'ตำบล', 'subdistricts')}`
    : `${districtName(state.index.districtByCode.get(state.district), {word: true})} · ${L(state.province === 'BKK' ? 'แขวง' : 'ตำบล', 'subdistricts')}`;
  $('col-value').textContent = state.company ? L('สถานประกอบการ', 'Establishments') : `${nameOf(m)} (${unitWord(m)})`;
  $('result-rows').innerHTML = renderTable(c, rows, {page: state.page, size: PAGE_SIZE});
  $('page-label').textContent = `${num(state.page + 1)} / ${num(pages)}`;
  $('prev-page').disabled = state.page === 0;
  $('next-page').disabled = state.page >= pages - 1;
  $('table-hint').textContent = L('เรียงจากมากไปน้อย · กดชื่อเพื่อเปิดพื้นที่ · ใช้แทนแผนที่ได้ครบ', 'Largest first · press a name to open it · reads everything the map shows');
}

/* ---------- legend and fills ---------- */
function heightScale(values, maxH) {
  const max = Math.max(1, ...values);
  return v => (v > 0 ? Math.sqrt(v / max) * maxH : 0);
}
function diagMeters(b) {
  const dx = (b[2] - b[0]) * 111320 * Math.cos(((b[1] + b[3]) / 2) * Math.PI / 180), dy = (b[3] - b[1]) * 110540;
  return Math.hypot(dx, dy);
}
function computeFills() {
  const ix = state.index, m = measure();
  const pf = new Map(), uf = new Map();
  let model = null, title = '';
  if (state.level === 'country') {
    const vals = new Map(ix.provinces.map(p => [p.id, state.company ? (state.company.byProvince.get(p.id) || 0) : valueOf(m.key, p)]));
    const measured = [...vals.values()].filter(v => v > 0);
    model = rampFor(measured, {scaleId: 'count', unit: state.company ? L('แห่ง', 'establishments') : unitWord(m), format: v => num(v)});
    const byValue = new Map(model.levels.map(l => [l.value, l]));
    const h = heightScale(measured, 260000);
    for (const [id, v] of vals) if (v > 0) pf.set(id, {fill: byValue.get(v)?.fill, h: h(v)}); else if (state.company) pf.set(id, {nodata: false});
    title = state.company ? L(`สถานประกอบการของ ${state.company.n}`, 'Establishments of this juristic person') : `${L('จังหวัด', 'Provinces')} · ${nameOf(m)}`;
  } else {
    const list = ix.unitsByProvince.get(state.province) || [];
    const vals = list.map(i => [i, unitValue(ix, m.key, i)]);
    const measured = vals.map(([, v]) => v).filter(v => v > 0);
    model = rampFor(measured, {scaleId: 'count', unit: unitWord(m), format: v => num(v)});
    const byValue = new Map(model.levels.map(l => [l.value, l]));
    const p = ix.provinceById.get(state.province);
    const h = heightScale(measured, Math.max(4000, diagMeters(p.bbox) * 0.12));
    for (const [i, v] of vals) uf.set(i, v > 0 ? {fill: byValue.get(v)?.fill, h: h(v)} : {nodata: false, fill: model.zero?.fill, h: 0});
    title = `${state.province === 'BKK' ? L('แขวง', 'Khwaeng') : L('ตำบล', 'Subdistricts')} · ${nameOf(m)}`;
  }
  state.fills = {p: pf, u: uf};
  state.legend = {model, title};
}
function renderLegend() {
  const {model, title} = state.legend || {};
  $('legend-title').textContent = model ? `${title} (${model.unit})` : title || '';
  $('legend-body').innerHTML = model?.levels?.length ? rampLegendHTML(model) : `<span class="hint">${esc(L('ไม่มีค่าที่นับได้', 'Nothing counted'))}</span>`;
  // 0.2.0: where the open province has matched buildings, their own 41-sample key (a different count, a different ramp).
  const bm = state.buildings?.model, here = state.level !== 'country' && state.buildings?.byProvince.get(state.province)?.length;
  if (bm?.levels?.length && here) $('legend-body').insertAdjacentHTML('beforeend', `<div class="legend-block co-building-key"><span class="legend-title">${esc(L('อาคารและสถานที่ · สถานประกอบการที่จด VAT (แห่ง)', 'Buildings and places · VAT establishments'))}</span>${rampLegendHTML(bm)}</div>`);
}

/* ---------- map ---------- */
function paintMap({fit = false} = {}) {
  computeFills();
  renderLegend();
  if (!state.map || !state.loaded) return;
  const map = state.map, ix = state.index;
  paintStates(map, SOURCES.provinces, ix.provinces.map(p => p.id), state.fills.p);
  const frame = state.level !== 'country' ? state.frames.get(state.province)?.units : null;
  if (frame && state.shownFrame !== state.province) {
    setUnitOutlines(map, frame);
    state.shownFrame = state.province; state.selUnit = null; state.hoverUnit = null;
  } else if (!frame && state.shownFrame) {
    setUnitOutlines(map, null);
    state.shownFrame = ''; state.selUnit = null; state.hoverUnit = null;
  }
  if (frame) paintStates(map, SOURCES.units, frame.features.map(f => f.id), state.fills.u);
  applyColumns();
  const bid = openBuildingRecord()?.id || null;
  for (const src of [SOURCES.buildings, SOURCES.buildingPins]) flag(map, src, 'selected', bid, state.selBuilding);
  state.selBuilding = bid;
  flag(map, SOURCES.provinces, 'open', state.level !== 'country' ? state.province : null, state.openProvince);
  state.openProvince = state.level !== 'country' ? state.province : null;
  if (frame) {
    flag(map, SOURCES.units, 'selected', state.unit >= 0 ? state.unit : null, state.selUnit);
    state.selUnit = state.unit >= 0 ? state.unit : null;
  }
  renderLabels();
  if (fit) fitView();
}
function fitView() {
  if (!state.map) return;
  const ix = state.index;
  let bounds = THAILAND;
  const pad = cameraPadding();
  if (state.level === 'unit') {
    const b = ix.units.bbox[state.unit];
    const e = Math.max(0.004, Math.max(b[2] - b[0], b[3] - b[1]) * 0.1);
    bounds = [[b[0] - e, b[1] - e], [b[2] + e, b[3] + e]];
  } else if (state.level === 'district') {
    const list = ix.unitsByDistrict.get(state.district) || [];
    const bb = list.map(i => ix.units.bbox[i]).filter(Boolean);
    if (bb.length) bounds = [[Math.min(...bb.map(b => b[0])), Math.min(...bb.map(b => b[1]))], [Math.max(...bb.map(b => b[2])), Math.max(...bb.map(b => b[3]))]];
  } else if (state.level === 'province') {
    const b = ix.provinceById.get(state.province)?.bbox;
    if (b) bounds = [[b[0], b[1]], [b[2], b[3]]];
  }
  state.lastFit = JSON.stringify(bounds) + state.view3d;
  const whole = state.map.cameraForBounds?.(THAILAND, {padding: pad});
  if (whole && Number.isFinite(whole.zoom)) {
    const floor = Math.max(2, Math.min(MIN_ZOOM, whole.zoom - 0.6));
    if (Math.abs(floor - state.map.getMinZoom()) > 0.01) state.map.setMinZoom(floor);
  }
  state.map.fitBounds(bounds, {padding: pad, maxZoom: state.level === 'unit' ? 15 : 12.5, pitch: state.view3d ? 50 : 0, bearing: state.view3d ? -12 : 0, duration: reduced() ? 0 : 700});
}
function cameraPadding() {
  const el = $('map');
  const h = el.clientHeight, w = el.clientWidth;
  const dock = (mobilePortrait() ? $('map-dock') : $('map-legend'))?.getBoundingClientRect(), box = el.getBoundingClientRect();
  const bottom = dock && dock.height ? Math.min(h * 0.45, box.bottom - dock.top + 12) : 24;
  const sheet = mobilePortrait() && $('panel').classList.contains('is-open') ? $('panel').getBoundingClientRect().height : 0;
  return {top: Math.min(72, h * 0.12), bottom: Math.max(bottom, sheet + 12), left: Math.min(32, w * 0.06), right: Math.min(64, w * 0.1)};
}
function renderLabels() {
  if (!state.provinceLabels || !state.unitLabels) return;
  const ix = state.index, m = measure();
  if (state.buildingLabels) {
    const list = state.level === 'country' || !state.buildings ? [] : state.buildings.byProvince.get(state.province) || [];
    const sel = openBuildingRecord()?.id;
    state.buildingLabels.update(list.map(b => ({id: b.id, name: buildingName(b), lang: EN && !b.nameEn ? 'th' : '', value: num(b.est),
      title: `${buildingName(b)} · ${num(b.est)} ${L('สถานประกอบการที่จด VAT', 'VAT establishments')}`, center: [b.lon, b.lat], state: 'measured', swatch: b.fill,
      selected: b.id === sel, rank: b.id === sel ? Infinity : b.est})).sort((a, c) => c.rank - a.rank));
  }
  if (state.level === 'country') {
    const items = ix.provinces.map(p => {
      const v = state.company ? (state.company.byProvince.get(p.id) || 0) : valueOf(m.key, p);
      return {id: p.id, name: provinceName(p), value: v ? num(v) : '', title: `${provinceName(p)} · ${num(v)} ${state.company ? L('แห่ง', 'establishments') : unitWord(m)}`,
        center: p.label, state: v ? 'measured' : 'zero', swatch: state.fills.p.get(p.id)?.fill || '', rank: v};
    }).sort((a, b) => b.rank - a.rank);
    state.provinceLabels.update(items);
    state.unitLabels.update([]);
    return;
  }
  state.provinceLabels.update([]);
  const list = state.level === 'country' ? [] : ix.unitsByProvince.get(state.province) || [];
  const u = ix.units;
  const items = list.map(i => {
    const v = unitValue(ix, m.key, i);
    return {id: i, name: unitName(ix, i), lang: EN && !u.en[i] ? 'th' : '', value: v ? num(v) : '', title: `${unitName(ix, i, {word: true})} · ${num(v)} ${unitWord(m)}`,
      center: u.center[i], state: v ? 'measured' : 'zero', swatch: state.fills.u.get(i)?.fill || '', selected: i === state.unit, rank: i === state.unit ? Infinity : v};
  }).sort((a, b) => b.rank - a.rank);
  state.unitLabels.update(items);
}

/* ---------- loading pieces ---------- */
async function fetchJSON(url, {timeout = 30000} = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, {signal: ctl.signal});
    if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.resource = url.split('?')[0]; e.status = r.status; throw e; }
    return await r.json();
  } catch (e) { e.resource ||= url.split('?')[0]; throw e; } finally { clearTimeout(timer); }
}
const PARTIAL = {
  'data/provinces.geojson': ['ขอบจังหวัด', 'แผนที่ไม่แสดงขอบจังหวัด ตารางและแผงข้อมูลยังใช้ได้', 'Province outlines', 'The map shows no province outlines; the panel and the table still work'],
  'data/series.json': ['อนุกรมเวลา', 'แผงไม่แสดงกราฟรายเดือนและรายปี', 'Time series', 'The panel shows no monthly or yearly charts'],
  'data/companies.json': ['รายชื่อนิติบุคคลหลายสาขา', 'ค้นหานิติบุคคลไม่ได้ ข้อมูลพื้นที่ยังใช้ได้', 'Multi-branch juristic persons', 'Juristic persons cannot be searched; the areas still work'],
  'data/buildings.json': ['อาคาร', 'แผนที่ไม่แสดงอาคาร 3 มิติ ข้อมูลพื้นที่ยังใช้ได้', 'Buildings', 'The map shows no 3D buildings; the areas still work'],
  frames: ['ขอบตำบลและแขวง', 'บางจังหวัดไม่แสดงขอบตำบล/แขวงบนแผนที่ ตารางยังใช้ได้', 'Subdistrict outlines', 'Some provinces show no subdistrict outlines on the map; the table still works'],
};
function partial(key) {
  const w = PARTIAL[key];
  if (w) window.dispatchEvent(new CustomEvent('citymeter:partial', {detail: {id: key, label: w[0], effect: w[1], labelEn: w[2], effectEn: w[3]}}));
}
function loadCompanies() {
  if (state.companies) return Promise.resolve(state.companies);
  state.companiesLoading ||= fetchJSON(`data/companies.json${V}`).then(j => { state.companies = decodeCompanies(j); keepDataNames(state.companies.list.map(c => c.n)); return state.companies; })
    .catch(e => { state.companiesLoading = null; partial('data/companies.json'); console.warn(e); return null; });
  return state.companiesLoading;
}
/** data/buildings.json (0.2.0): the buildings of 37_BUILDING_LINKS, each with its establishments, decoded once. */
function decodeBuildings(json) {
  const ix = state.index;
  const list = json.buildings.map(b => {
    const u = ix.byCode.get(b.s);
    return {...b, u: u ?? -1, p: u != null ? ix.units.p[u] : '', d: u != null ? ix.units.d[u] : ''};
  });
  const byId = new Map();
  for (const b of list) { byId.set(b.id, b); for (const v of b.venues) if (!byId.has(v.id)) byId.set(v.id, b); }
  const group = key => {
    const m = new Map();
    for (const b of list) { const k = key(b); if (k === '' || k === -1) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(b); }
    return m;
  };
  const byCompany = new Map();
  for (const b of list) {
    const per = new Map();
    for (const [t] of b.links) per.set(t, (per.get(t) || 0) + 1);
    for (const [t, n] of per) { if (!byCompany.has(t)) byCompany.set(t, []); byCompany.get(t).push([b, n]); }
  }
  for (const arr of byCompany.values()) arr.sort((a, c) => c[1] - a[1]);
  const model = rampFor(list.map(b => b.est), {scaleId: 'count', unit: L('แห่ง', 'establishments'), format: v => num(v)});
  const byValue = new Map(model.levels.map(l => [l.value, l]));
  for (const b of list) b.fill = byValue.get(b.est)?.fill || model.levels[model.levels.length - 1]?.fill;
  const footprints = {type: 'FeatureCollection', features: list.filter(b => b.fp).map(b => ({type: 'Feature', properties: {id: b.id, fill: b.fill, h: b.h},
    geometry: b.fp.length === 1 ? {type: 'Polygon', coordinates: [b.fp[0]]} : {type: 'MultiPolygon', coordinates: b.fp.map(r => [r])}}))};
  const pins = {type: 'FeatureCollection', features: list.filter(b => !b.fp).map(b => ({type: 'Feature', properties: {id: b.id, fill: b.fill}, geometry: {type: 'Point', coordinates: [b.lon, b.lat]}}))};
  return {meta: json.meta, names: json.names, list, byId, byProvince: group(b => b.p), byDistrict: group(b => b.d), byUnit: group(b => b.u), byCompany, model,
    geo: {footprints, pins, credit: CM_ATTRIBUTION}};
}
function loadBuildings() {
  if (state.buildings) return Promise.resolve(state.buildings);
  if (!state.index) return Promise.resolve(null);
  state.buildingsLoading ||= fetchJSON(`data/buildings.json${V}`).then(json => {
    state.buildings = decodeBuildings(json);
    keepDataNames(state.buildings.list.filter(b => !b.nameEn).map(b => b.name));
    if (state.map && state.loaded) setBuildings(state.map, state.buildings.geo);
    update();
    return state.buildings;
  }).catch(e => { state.buildingsLoading = null; partial('data/buildings.json'); console.warn(e); return null; });
  return state.buildingsLoading;
}
async function openBuilding(id) {
  const all = await loadBuildings();
  const b = all?.byId.get(String(id));
  if (!b) return;
  state.company = null; state.companyId = '';
  if (b.u >= 0) { state.level = 'unit'; state.province = b.p; state.district = b.d; state.unit = b.u; }
  state.buildingId = b.id; state.page = 0;
  update();
  openMobilePanel();
  $('panel-view').scrollTop = 0;
  frameBuilding(b);
}
function frameBuilding(b) {
  if (!state.map) return;
  state.lastFit = `building:${b.id}`;
  state.map.easeTo({center: [b.lon, b.lat], zoom: b.fp ? 16.3 : 16, pitch: 55, bearing: -14, padding: cameraPadding(), duration: reduced() ? 0 : 900});
}
function closeBuilding() { state.buildingId = ''; update(); }
/** Area columns in 3D give way to the buildings from BUILDING_CLOSE (a 4 km column would bury a 200 m tower). */
function applyColumns() {
  if (!state.map) return;
  state.columnsClose = state.level !== 'country' && state.map.getZoom() >= BUILDING_CLOSE;
  setColumns(state.map, state.view3d && !state.columnsClose, state.level === 'country');
}
async function ensureFrame(code) {
  if (!code || state.frames.has(code)) return state.frames.get(code);
  if (state.framesLoading.has(code)) return state.framesLoading.get(code);
  const task = fetchJSON(`data/frames/${code}.json${V}`, {timeout: 45000}).then(json => {
    if (!json?.units || !Array.isArray(json.units.features)) throw new Error('Invalid frame');
    state.frames.set(code, json);
    state.framesLoading.delete(code);
    if (state.province === code) {
      paintMap({fit: false});
      if ((state.level === 'unit' || state.level === 'district') && !state.company && !openBuildingRecord()) $('panel-view').innerHTML = state.level === 'unit' ? renderUnit(ctx(), state.unit) : renderDistrict(ctx(), state.district);
    }
    return json;
  }).catch(e => { state.framesLoading.delete(code); partial('frames'); console.warn('Outlines unavailable', code, e); });
  state.framesLoading.set(code, task);
  return task;
}

/* ---------- map events ---------- */
const MAP_LOCALE = {
  'Map.Title': L('แผนที่นิติบุคคลรายพื้นที่', 'Map of juristic persons by area'), 'NavigationControl.ZoomIn': L('ซูมเข้า', 'Zoom in'), 'NavigationControl.ZoomOut': L('ซูมออก', 'Zoom out'),
  'NavigationControl.ResetBearing': L('หมุนกลับทิศเหนือ (ลากเพื่อหมุนหรือเอียง)', 'Reset bearing (drag to rotate or tilt)'), 'Popup.Close': L('ปิด', 'Close'),
};
function initMap() {
  state.mapTheme = theme();
  state.budget = mapBudget();
  const map = new maplibregl.Map({container: 'map', bounds: THAILAND, fitBoundsOptions: {padding: 24}, pitch: 0, maxPitch: 70, minZoom: MIN_ZOOM, renderWorldCopies: false,
    attributionControl: {compact: true, customAttribution: L('ข้อมูล: กรมสรรพากร · ขอบพื้นที่: CityMETER', 'Data: Revenue Department · outlines: CityMETER')},
    locale: MAP_LOCALE, style: buildMapStyle(state.mapTheme), pixelRatio: budgetPixelRatio(state.budget), maxTileCacheZoomLevels: state.budget.cacheZoomLevels, dragRotate: true});
  state.map = map;
  guardRetainedTiles(map, maplibregl.version);
  guardElevationFreeze(map, maplibregl.version);
  map.addControl(new maplibregl.NavigationControl({showCompass: true, visualizePitch: true}), 'top-right');
  state.attribObserver = trackAttribution(map);
  const reserved = () => {
    if (!mobilePortrait()) return 28;
    const d = $('map-dock').getBoundingClientRect();
    return d.height ? Math.max(0, $('map').getBoundingClientRect().bottom - d.top + 4) : 28;
  };
  state.provinceLabels = installAreaLabels(map, $('map'), {className: 'province-label', hostId: 'province-labels', hostLabel: L('จังหวัดบนแผนที่', 'Provinces on the map'),
    verb: L('กดเพื่อเปิดจังหวัด', 'press to open the province'), reservedBottom: reserved, onSelect: id => openProvince(id), maxLabels: 30});
  state.unitLabels = installAreaLabels(map, $('map'), {className: 'neighborhood-label', hostId: 'unit-labels', hostLabel: L('ตำบลและแขวงบนแผนที่', 'Subdistricts on the map'),
    verb: L('กดเพื่อเปิด', 'press to open'), reservedBottom: reserved, onSelect: id => openUnit(id), minZoom: 7.5, maxZoom: 14.5, maxLabels: 30});
  state.buildingLabels = installAreaLabels(map, $('map'), {className: 'neighborhood-label building-label', hostId: 'building-labels', hostLabel: L('อาคารบนแผนที่', 'Buildings on the map'),
    verb: L('กดเพื่อเปิดอาคาร', 'press to open the building'), reservedBottom: reserved, onSelect: id => openBuilding(id), minZoom: 14.5, maxLabels: 14});
  map.on('style.load', () => {
    installLayers(map, {provinces: state.provincesGeo, buildings: state.buildings?.geo || null});
    state.selBuilding = null; state.hoverBuilding = null;
    state.loaded = true;
    state.shownFrame = ''; state.selUnit = null; state.hoverUnit = null; state.openProvince = null; state.hoverProvince = null;
    paintMap({fit: false});
  });
  map.on('load', () => { if (!state.lastFit) fitView(); window.dispatchEvent(new CustomEvent('citymeter:map-ready')); });
  map.on('moveend', keepThailandInView);
  map.on('zoomend', () => { if ((state.level !== 'country' && map.getZoom() >= BUILDING_CLOSE) !== state.columnsClose) applyColumns(); });
  map.on('click', onMapClick);
  map.on('mousemove', onMapMove);
  map.on('mouseout', clearHover);
  map.on('error', e => console.warn('Map resource', e.error?.message || e));
  watchContext(map, () => { window.dispatchEvent(new CustomEvent('citymeter:map-trouble', {detail: {kind: 'context-lost'}})); });
}
/**
 * The map's credit must stay readable (family rule, owner 2026-11-12; Commercial District's trackAttribution): its
 * live height becomes --attrib-height, so on a phone the dock stands above the open credit, and .is-attrib-compact
 * lets the dock drop to the tray once the credit folds to its (i) button. Wider than a phone the legend and the
 * status line sit bottom-left and the credit bottom-right; where the map is too narrow for both side by side (a
 * tablet held upright, 761–880 px), .is-legend-lifted stands them above the open credit. 0.1.1: on
 * citymeter.pages.dev at 393 px the dock stood over the credit's first line (the stylesheet's 32 px fallback for a
 * credit of two lines), and at 800 px the legend stood over the credit wrapped to four lines.
 */
function trackAttribution(map) {
  const panel = map.getContainer().closest('.map-panel');
  const el = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
  if (!panel || !el) return null;
  const legend = $('map-legend'), status = $('map-status');
  let frame = 0;
  const set = () => {
    frame = 0;
    const box = el.getBoundingClientRect();
    const folded = el.classList.contains('maplibregl-compact') && !el.classList.contains('maplibregl-compact-show');
    panel.style.setProperty('--attrib-height', `${Math.ceil(box.height) + 10}px`);
    panel.classList.toggle('is-attrib-compact', folded);
    const clash = e => Boolean(e?.offsetWidth) && e.getBoundingClientRect().right > box.left - 4;
    panel.classList.toggle('is-legend-lifted', !mobilePortrait() && !folded && box.width > 0 && (clash(legend) || clash(status)));
    state.provinceLabels?.layout();
    state.unitLabels?.layout();
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(set); };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  for (const e of [el, legend, status]) if (e) observer?.observe(e);
  if (typeof MutationObserver === 'function') new MutationObserver(schedule).observe(el, {attributes: true, attributeFilter: ['class']});
  window.addEventListener('resize', schedule);
  set();
  return observer;
}
let boundsCheck = 0;
function keepThailandInView(e) {
  if (!e?.originalEvent) return;
  clearTimeout(boundsCheck);
  boundsCheck = setTimeout(() => {
    const map = state.map;
    if (!map || map.isMoving?.()) return;
    const b = map.getBounds();
    const [dx, dy] = thailandShift({west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth()});
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return;
    const c = map.getCenter();
    map.easeTo({center: [c.lng + dx, Math.max(-60, Math.min(60, c.lat + dy))], duration: reduced() ? 0 : 300});
  }, 0);
}
const unitLayers = () => (state.view3d && state.level !== 'country' ? [LAYERS.unitColumns] : [LAYERS.unitFill, LAYERS.unitHatch]);
const provinceLayers = () => (state.view3d && state.level === 'country' ? [LAYERS.provinceColumns] : [LAYERS.provinceFill, LAYERS.provinceHatch]);
function hitUnit(point) {
  if (!state.shownFrame) return null;
  const f = state.map.queryRenderedFeatures(point, {layers: unitLayers().filter(l => state.map.getLayer(l))})[0];
  return f ? Number(f.id) : null;
}
function hitProvince(point) {
  const f = state.map.queryRenderedFeatures(point, {layers: provinceLayers().filter(l => state.map.getLayer(l))})[0];
  return f ? String(f.id) : null;
}
function hitBuilding(point) {
  const layers = [LAYERS.buildings, LAYERS.buildingPins].filter(l => state.map.getLayer(l));
  const f = layers.length ? state.map.queryRenderedFeatures(point, {layers})[0] : null;
  return f ? state.buildings?.byId.get(String(f.properties.id)) || null : null;
}
function onMapClick(e) {
  if (!state.loaded) return;
  const b = hitBuilding(e.point);
  if (b) { openBuilding(b.id); return; }
  const unit = hitUnit(e.point);
  if (unit != null && state.index.units.p[unit] === state.province) { openUnit(unit); return; }
  const code = hitProvince(e.point);
  if (code && (state.level === 'country' || code !== state.province)) openProvince(code);
}
function onMapMove(e) {
  if (!state.loaded) return;
  const ix = state.index, m = measure();
  const hb = hitBuilding(e.point);
  if (hb) {
    const tip = $('map-tip');
    flag(state.map, SOURCES.units, 'hover', null, state.hoverUnit); state.hoverUnit = null;
    state.map.getCanvas().style.cursor = 'pointer';
    tip.innerHTML = `<strong${EN && !hb.nameEn ? ' lang="th" translate="no"' : ''}>${esc(buildingName(hb))}</strong><span>${esc(L(`สถานประกอบการที่จด VAT ${num(hb.est)} แห่ง`, `${num(hb.est)} VAT establishments`))}</span>`;
    tip.hidden = false;
    const w = $('map').clientWidth;
    tip.style.left = `${Math.min(e.point.x + 14, w - tip.offsetWidth - 8)}px`;
    tip.style.top = `${Math.max(e.point.y - tip.offsetHeight - 10, 52)}px`;
    return;
  }
  const unit = hitUnit(e.point);
  const code = unit == null ? hitProvince(e.point) : null;
  flag(state.map, SOURCES.units, 'hover', unit, state.hoverUnit);
  state.hoverUnit = unit;
  const provinceHover = code && (state.level === 'country' || code !== state.province) ? code : null;
  flag(state.map, SOURCES.provinces, 'hover', provinceHover, state.hoverProvince);
  state.hoverProvince = provinceHover;
  state.map.getCanvas().style.cursor = unit != null || provinceHover ? 'pointer' : '';
  const tip = $('map-tip');
  if (unit != null) {
    const d = ix.districtByCode.get(ix.units.d[unit]);
    tip.innerHTML = `<strong${EN && !ix.units.en[unit] ? ' lang="th" translate="no"' : ''}>${esc(unitName(ix, unit, {word: true}))}</strong><span>${esc(`${districtName(d, {word: true})} · ${nameOf(m)} ${num(unitValue(ix, m.key, unit))} ${unitWord(m)}`)}</span>`;
  } else if (provinceHover) {
    const p = ix.provinceById.get(provinceHover);
    const v = state.company ? (state.company.byProvince.get(p.id) || 0) : valueOf(m.key, p);
    tip.innerHTML = `<strong>${esc(provinceName(p))}</strong><span>${esc(state.level === 'country' ? `${state.company ? L('สถานประกอบการ', 'Establishments') : nameOf(m)} ${num(v)}` : L('กดเพื่อเปิดจังหวัดนี้', 'Press to open this province'))}</span>`;
  }
  if (unit != null || provinceHover) {
    tip.hidden = false;
    const w = $('map').clientWidth;
    tip.style.left = `${Math.min(e.point.x + 14, w - tip.offsetWidth - 8)}px`;
    tip.style.top = `${Math.max(e.point.y - tip.offsetHeight - 10, 52)}px`;
  } else tip.hidden = true;
}
function clearHover() {
  if (!state.map || !state.loaded) return;
  flag(state.map, SOURCES.units, 'hover', null, state.hoverUnit); state.hoverUnit = null;
  flag(state.map, SOURCES.provinces, 'hover', null, state.hoverProvince); state.hoverProvince = null;
  $('map-tip').hidden = true;
}

/* ---------- panel and controls ---------- */
function openMobilePanel() {
  if (!mobilePortrait()) return;
  $('panel').classList.add('is-open');
  $('mobile-panel').setAttribute('aria-expanded', 'true');
}
function closeMobilePanel() {
  $('panel').classList.remove('is-open');
  $('mobile-panel').setAttribute('aria-expanded', 'false');
}
function openTable() { state.tableOpen = true; state.page = 0; renderTablePanel(); closeMobilePanel(); $('results').scrollIntoView?.({block: 'nearest'}); $('toggle-table').focus({preventScroll: true}); save(); }
function closeTable() { state.tableOpen = false; renderTablePanel(); $('open-table').focus({preventScroll: true}); save(); }
function onAction(e) {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const id = b.dataset.id;
  switch (b.dataset.action) {
    case 'open-province': openProvince(id); break;
    case 'open-district': openDistrict(id); break;
    case 'open-unit': openUnit(id); break;
    case 'open-company': openCompany(id); break;
    case 'close-company': openCountry(); break;
    case 'open-building': openBuilding(id); break;
    case 'close-building': closeBuilding(); break;
    case 'crumb-site': { const x = openBuildingRecord(); if (x) frameBuilding(x); break; }
    case 'open-table': openTable(); break;
    case 'open-help': openHelp(b.dataset.section); break;
    case 'crumb-country': openCountry(); break;
    case 'crumb-province': openProvince(id || state.province); break;
    case 'crumb-area': openDistrict(state.district); break;
    case 'crumb-network': break;
    case 'crumb-expand': b.closest('.crumbs')?.classList.add('is-expanded'); break;
    default: break;
  }
}
function openHelp(section) {
  const d = $('usage-help');
  if (!d.open) d.showModal?.();
  if (section) d.querySelector(`#help-${section}`)?.scrollIntoView?.({block: 'start'});
}
function wireSearch() {
  const input = $('search'), list = $('search-results');
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); };
  const kindWord = {P: L('จังหวัด', 'Province'), D: L('อำเภอ/เขต', 'District'), S: L('ตำบล/แขวง', 'Subdistrict'), C: L('นิติบุคคล', 'Juristic person')};
  const run = () => {
    const q = input.value;
    if (!q.trim()) { close(); return; }
    const ix = state.index;
    const hits = search(ix, q, {companies: state.companies?.list, limit: 14});
    list.innerHTML = hits.length ? hits.map((h, k) => {
      let label = '', sub = '', act = '', id = h.id, lang = '';
      if (h.kind === 'P') { label = provinceName(ix.provinceById.get(h.id)); act = 'open-province'; }
      else if (h.kind === 'D') { const d = ix.districtByCode.get(h.id); label = districtName(d, {word: true}); sub = provinceName(ix.provinceById.get(d.p)); act = 'open-district'; lang = EN && !d.en ? 'th' : ''; }
      else if (h.kind === 'S') { label = unitName(ix, h.id, {word: true}); const d = ix.districtByCode.get(ix.units.d[h.id]); sub = `${districtName(d)} · ${provinceName(ix.provinceById.get(ix.units.p[h.id]))}`; act = 'open-unit'; lang = EN && !ix.units.en[h.id] ? 'th' : ''; }
      else { const c = state.companies.byId.get(h.id); label = c.n; sub = `${num(c.est)} ${L('สถานประกอบการ', 'establishments')}`; act = 'open-company'; lang = 'th'; }
      return `<li role="option" id="hit-${k}"><button type="button" data-action="${act}" data-id="${esc(id)}"><span${lang ? ` lang="${lang}" translate="no"` : ''}>${esc(label)}</span><span class="hint">${esc(kindWord[h.kind])}${sub ? ` · ${esc(sub)}` : ''}</span></button></li>`;
    }).join('') : `<li class="hint">${esc(L('ไม่พบชื่อนี้', 'No match'))}</li>`;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };
  input.addEventListener('focus', () => loadCompanies().then(() => { if (input.value.trim()) run(); }), {once: true});
  input.addEventListener('input', run);
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Enter') { e.preventDefault(); list.querySelector('button')?.click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('button')?.focus(); }
  });
  list.addEventListener('click', e => { if (e.target.closest('button')) { close(); input.value = ''; } });
  list.addEventListener('keydown', e => {
    const items = [...list.querySelectorAll('button')], k = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(k + 1, items.length - 1)]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (k <= 0 ? input : items[k - 1]).focus(); }
    if (e.key === 'Escape') { close(); input.focus(); }
  });
  $('filters').addEventListener('submit', e => e.preventDefault());
}
function wireEvents() {
  document.body.addEventListener('click', onAction);
  $('measure').innerHTML = MEASURES.map(x => `<option value="${esc(x.key)}">${esc(nameOf(x))}</option>`).join('');
  $('measure').addEventListener('change', e => setMeasure(e.target.value));
  $('theme').onchange = applyTheme;
  $('country-map').onclick = openCountry;
  $('fit-map').onclick = fitView;
  $('toggle-3d').onclick = () => {
    state.view3d = !state.view3d;
    $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
    $('map').closest('.map-panel').classList.toggle('is-3d', state.view3d);
    if (state.map && state.loaded) setColumns(state.map, state.view3d, state.level === 'country');
    fitView();
    save();
  };
  $('open-table').onclick = () => (state.tableOpen ? closeTable() : openTable());
  $('toggle-table').onclick = closeTable;
  $('prev-page').onclick = () => { state.page = Math.max(0, state.page - 1); renderTablePanel(); };
  $('next-page').onclick = () => { state.page += 1; renderTablePanel(); };
  $('open-help').onclick = () => openHelp();
  $('open-help-sheet').onclick = () => openHelp();
  $('close-help').onclick = () => $('usage-help').close();
  $('mobile-panel').onclick = () => ($('panel').classList.contains('is-open') ? closeMobilePanel() : openMobilePanel());
  $('close-mobile-panel').onclick = closeMobilePanel;
  wireSearch();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if ($('theme').value === 'auto') applyTheme(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || $('usage-help').open || e.target.closest('input, select, textarea')) return;
    if (state.company) openCountry();
    else if (state.level === 'unit') openDistrict(state.district);
    else if (state.level === 'district') openProvince(state.province);
    else if (state.level === 'province') openCountry();
  });
}

/* ---------- start ---------- */
async function init() {
  try {
    const [indexJSON, provincesJSON, seriesJSON] = await Promise.all([
      fetchJSON(`data/index.json${V}`),
      fetchJSON(`data/provinces.geojson${V}`).catch(e => { partial('data/provinces.geojson'); console.warn(e); return null; }),
      fetchJSON(`data/series.json${V}`).catch(e => { partial('data/series.json'); console.warn(e); return null; }),
    ]);
    state.index = decodeIndex(indexJSON);
    state.series = seriesJSON;
    state.provincesGeo = provincesJSON;
    registerDataNames(state.index);
    restore(nav.read());
    try { $('theme').value = localStorage.getItem(THEME_KEY) || 'auto'; } catch {}
    applyTheme();
    wireEvents();
    $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
    $('map').closest('.map-panel').classList.toggle('is-3d', state.view3d);
    update();
    if (state.level !== 'country') openMobilePanel();
    window.dispatchEvent(new CustomEvent('citymeter:ready'));
    startMap();
  } catch (e) {
    window.dispatchEvent(new CustomEvent('citymeter:load-error', {detail: {message: L('โหลดข้อมูลนิติบุคคลไม่สำเร็จ กรุณาลองใหม่', 'The data did not load; please try again'), error: e}}));
    console.error(e);
  }
}
async function startMap() {
  try { await loadMapLibrary(); initMap(); } catch (e) {
    console.error(e);
    const f = $('map-failure');
    f.hidden = false;
    f.innerHTML = `<p>${esc(L('แผนที่โหลดไม่สำเร็จ ข้อมูลในแผงและตารางยังใช้ได้', 'The map did not load; the panel and the table still work'))}</p>`;
  }
}
// Developer hook for live checks in a browser console (not an API; may change without notice).
window.__citymeter = {state, get map() { return state.map; }, update, openProvince, openDistrict, openUnit, openCompany, openCountry, setMeasure, fitView};
init();
