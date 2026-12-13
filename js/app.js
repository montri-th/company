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
import {renderCountry, renderProvince, renderDistrict, renderUnit, renderCompany, renderBuilding, buildingName, tableRows, renderTable, esc, num, provinceName, districtName, unitName,
  areaListsBody, listResults, focusCard, areaWhere} from './panel.js';
import {createListStore, rowsIn, rowOf, listView, areaSeries, queryKey, PAGE, areaEvents, areaIndustry} from './lists.js';
import {rampFor, rampLegendHTML} from './scales.js';
import {installLayers, setUnitOutlines, paintStates, flag, installAreaLabels, setColumns, setBuildings, quietPins, cssVar, SOURCES, LAYERS, BUILDING_CLOSE, FILL_MAX_ZOOM} from './maplayers.js';
import {installMassing, outerRings} from './massing.js';
import {joinBuildings, buildingsAtPoints, nearestBuilding, interiorOf} from './shell/building-join.js';
import {createBuildingUnitStore, cmTileUrl, CM_ATTRIBUTION} from './shell/building-units.js';
import {installVenueXray} from './shell/venue-xray.js';
import {fitBuilding, fitPitched, twoPointBearing, BUILDING_MAX_ZOOM} from './shell/camera.js';
import {pointInRing} from './shell/geometry.js';
import {loadMapLibrary} from './shell/vendors.js';
import {buildMapStyle, basemapPalette, TILEJSON_URL, MASSING_BEFORE, VENUE_XRAY_BEFORE} from './shell/map-style.js';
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
  // 0.4.0 · the open place in 3D, drawn the family's way (Office, Hospital): massing, CityMETER units, join, x-ray, camera
  tileTemplate: '', massing: null, xray: null, buildingUnits: null, join: null, scene: null, sceneSig: '', framed: '', userCamera: false,
  placeReach: null, massingFor: '', massingRead: '', framedFor: '', refits: 0, framedBox: null, legendClose: false,
  // 0.4.8 · every establishment of an area, the name search, the juristic person opened from them (data/lists)
  lists: null, listsMeta: null, listMulti: new Set(), area: null, listUI: {key: '', tab: 'hq', filter: '', sort: 'name', shown: PAGE},
  focusId: '', focus: null,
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
  else if (state.focusId) p.set('company', state.focusId);
  if (state.buildingId) p.set('building', state.buildingId);
  if (state.measure !== DEFAULT_MEASURE) p.set('metric', state.measure);
  if (state.view3d) p.set('view3d', '1'); else if (state.buildingId) p.set('view3d', '0');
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
  // A place opens in 3D unless the address asks for 2D (0.4.0: as the family's Office and Hospital); the areas keep 2D by default.
  state.view3d = own.get('view3d') === '1' || (Boolean(own.get('building')) && own.get('view3d') !== '0');
  state.tableOpen = own.get('view') === 'table';
  const co = own.get('company');
  const coOk = /^\d{13}$/.test(co || '');
  // ten or more establishments: the national view (data/companies.json); any other juristic person (0.4.8): its card
  // in the area the address opens, or at the country level
  state.companyId = coOk && state.level === 'country' ? co : '';
  state.company = null;
  state.focusId = coOk && state.level !== 'country' ? co : '';
  state.focus = null;
  if (state.companyId) loadCompanies().then(() => { state.company = state.companies?.byId.get(state.companyId) || null; if (!state.company) { state.focusId = state.companyId; state.companyId = ''; } update(); });
  const building = own.get('building');
  // a venue id of any family dataset (SC-…, OFF-…, CMH-…, HOTEL-TAT-…, EST-IEAT-…, factory-reg:…, a uuid): checked against
  // data/buildings.json once it loads, never trusted as markup
  state.buildingId = building && /^[\w][\w:.-]{1,79}$/.test(building) ? building : '';
  if (state.buildingId) loadBuildings().then(b => {
    const x = b?.byId.get(state.buildingId);
    state.buildingId = x ? x.id : '';
    if (x && x.u >= 0 && state.level === 'country' && !state.company) { state.level = 'unit'; state.province = x.p; state.district = x.d; state.unit = x.u; }
    state.framed = ''; state.userCamera = false; state.placeReach = null;
    update();
    if (x) frameBuilding(x);
  });
  state.page = 0;
}

/* ---------- context ---------- */
const measure = () => measureOf(state.measure);
const ctx = () => ({index: state.index, measure: measure(), level: state.level, province: state.province, district: state.district, unit: state.unit,
  company: state.company, series: state.series, frame: state.frames.get(state.province) || null, frameReady: state.frames.has(state.province),
  buildings: state.buildings, companiesById: state.companies?.byId || null, scene: state.scene, listsMeta: state.listsMeta});
/** Every place point [lon, lat] and site point: the massing keeps the CityMETER building that holds one where no OSM
 *  building does (D36). Recomputed when data/buildings.json arrives. */
function placePoints() {
  if (!state.buildings) return [];
  if (placePoints.of !== state.buildings) {
    placePoints.of = state.buildings;
    placePoints.list = state.buildings.list.flatMap(x => [...(x.points || [[x.lon, x.lat]]), ...(x.site?.pts || [])]).filter(p => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]));
  }
  return placePoints.list;
}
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
function go(level, {province = '', district = '', unit = -1, keepFocus = false} = {}) {
  state.level = level; state.province = province; state.district = district; state.unit = unit; state.page = 0;
  if (level !== 'country') { state.company = null; state.companyId = ''; }
  if (!keepFocus) { state.focusId = ''; state.focus = null; }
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
  state.company = co; state.companyId = co.id; state.buildingId = ''; state.focusId = ''; state.focus = null;
  state.level = 'country'; state.province = ''; state.district = ''; state.unit = -1; state.page = 0;
  update({fit: true});
  openMobilePanel();
  $('panel-view').scrollTop = 0;
}
/* ---------- every establishment of an area and the juristic person opened from the search or a list (0.4.8) ----------
 * Owner 2026-12-13 21:05, VERBATIM: “… 3. ทำไมค้นชื่อบริษัทจึงไม่พบหลายแห่ง 4. ในพื้นที่ที่เล็กที่สุดเช่นตำบล ควรจะแสดง รายชื่อนิติบุคคล
 * ในนั้นได้ครบทุกรายชื่อด้วยมั้ย ถ้าทำได้ ขอให้ทำเลย”. A district or a subdistrict reads its bundle (data/lists/a, every
 * establishment of a group of districts) once; the panel draws the area's series and its list; the reader's tab, filter
 * and order stay while the panel redraws for other reasons, and reset when the area changes. */
const areaKey = () => (state.level === 'unit' && state.unit >= 0 ? state.index.units.code[state.unit] : state.level === 'district' ? state.district : '');
function afterPanel() {
  if (openBuildingRecord() || state.company) return;
  fillFocus();
  fillArea();
}
async function fillArea() {
  const key = areaKey();
  if (!key || !document.querySelector('#co-area .co-area-body')) return;
  if (state.listUI.key !== key) state.listUI = {key, tab: 'hq', filter: '', sort: 'name', shown: PAGE, indYear: ''};
  if (state.area?.key === key) { renderAreaBody(); return; }
  try {
    const events = loadEvents(key);  // 0.5.0: the province's DBD registrations and dissolutions, fetched beside the list
    const industry = loadIndustry(key);  // 0.5.1: the same events by industry and their registered capital
    const meta = state.listsMeta || await state.lists.loadMeta();
    const district = key.length === 6 ? key.slice(0, 4) : key;
    const bi = meta.districtBundle[district];
    if (bi == null) throw new Error(`No bundle for ${district}`);
    const bundle = await state.lists.bundle(bi);
    if (areaKey() !== key) return;
    const ks = rowsIn(bundle, key.length === 6 ? {unit: key} : {district: key});
    const ev = await events;
    const ind = await industry;
    if (areaKey() !== key) return;
    state.area = {key, bundle, ks, series: areaSeries(bundle, ks), events: ev, industry: ind};
    renderAreaBody();
  } catch (e) {
    const box = document.querySelector('#co-area .co-area-body');
    if (box && areaKey() === key) box.innerHTML = `<p class="hint">${esc(L('โหลดรายชื่อไม่สำเร็จ ข้อมูลพื้นที่ยังใช้ได้', 'The list did not load; the area still works'))}</p>`;
    partial('data/lists'); console.warn('Area list', key, e);
  }
}
/** DBD registrations and dissolutions of a district or a subdistrict (data/events/<ABBR>.json, one file a province, 0.5.0);
 * never rejects: a failed file gives {failed: true} and the list still draws. */
const eventsFiles = new Map();
function loadEvents(key) {
  const p = state.index?.provinceByCode.get(String(key).slice(0, 2));
  if (!p) return Promise.resolve(null);
  if (!eventsFiles.has(p.id)) {
    eventsFiles.set(p.id, fetchJSON(`data/events/${p.id}.json${V}`, {timeout: 45000}).then(j => {
      if (!j || j.p !== p.id || !Array.isArray(j.months) || !j.d || !j.s) throw new Error(`Invalid data/events/${p.id}.json`);
      return j;
    }).catch(e => { eventsFiles.delete(p.id); throw e; }));
  }
  return eventsFiles.get(p.id).then(file => areaEvents(file, key)).catch(e => { partial('data/events'); console.warn('Area events', key, e); return {failed: true}; });
}
/** The same events by TSIC section and the registered capital of each year (data/industry/<ABBR>.json, 0.5.1); never rejects. */
const industryFiles = new Map();
function loadIndustry(key) {
  const p = state.index?.provinceByCode.get(String(key).slice(0, 2));
  if (!p) return Promise.resolve(null);
  if (!industryFiles.has(p.id)) {
    industryFiles.set(p.id, fetchJSON(`data/industry/${p.id}.json${V}`, {timeout: 45000}).then(j => {
      if (!j || j.p !== p.id || !Array.isArray(j.years) || !Array.isArray(j.sections) || !j.d || !j.s) throw new Error(`Invalid data/industry/${p.id}.json`);
      return j;
    }).catch(e => { industryFiles.delete(p.id); throw e; }));
  }
  return industryFiles.get(p.id).then(file => areaIndustry(file, key)).catch(e => { partial('data/industry'); console.warn('Area industry', key, e); return {failed: true}; });
}
function areaView() {
  const a = state.area;
  a.view = listView(a.bundle, a.ks, state.listUI);
  return a.view;
}
function renderAreaBody({focus = ''} = {}) {
  const box = document.querySelector('#co-area .co-area-body');
  if (!box || !state.area || state.area.key !== areaKey()) return;
  box.innerHTML = areaListsBody(ctx(), {series: state.area.series, view: areaView(), ui: {...state.listUI, focusId: state.focusId}, district: state.area.key.length === 4, events: state.area.events, industry: state.area.industry, key: state.area.key});
  if (focus) box.querySelector(focus)?.focus();
}
function renderAreaResults() {
  const box = document.querySelector('#co-area .co-list-results');
  if (!box || !state.area) return;
  const prev = state.area.view?.rows.length || 0;
  const view = state.listUI.shown > PAGE && state.area.view ? state.area.view : areaView();
  box.innerHTML = listResults(ctx(), view, {...state.listUI, focusId: state.focusId}, state.area.key.length === 4);
  // after “show more”, the first new row takes the focus so a keyboard reader carries on where the list grew
  if (state.listUI.shown > PAGE && prev) box.querySelectorAll('.co-row-btn')[state.listUI.shown - PAGE]?.focus();
}
let filterTimer = 0;
function wireAreaList() {
  const view = $('panel-view');
  view.addEventListener('input', e => {
    if (e.target.id !== 'co-list-filter') return;
    clearTimeout(filterTimer);
    const value = e.target.value;
    filterTimer = setTimeout(() => { state.listUI = {...state.listUI, filter: value, shown: PAGE}; renderAreaResults(); }, 140);
  });
  view.addEventListener('change', e => {
    if (e.target.id !== 'co-list-sort') return;
    state.listUI = {...state.listUI, sort: e.target.value, shown: PAGE};
    renderAreaResults();
  });
}
/** The juristic person's card, at the top of the panel under its heading. */
async function fillFocus() {
  const id = state.focusId;
  const view = $('panel-view');
  if (!id) return;
  let box = view.querySelector('#co-focus');
  if (!box) {
    const head = view.querySelector('.li-head');
    (head || view).insertAdjacentHTML(head ? 'afterend' : 'afterbegin', '<div id="co-focus"></div>');
    box = view.querySelector('#co-focus');
  }
  if (state.focus?.id === id) { box.innerHTML = state.focus.ent ? focusCard(ctx(), state.focus.ent, state.focus.hq) : notFound(id); return; }
  box.innerHTML = focusCard(ctx(), null, null);
  try {
    const ent = await state.lists.byNumber(id);
    let hq = null;
    if (ent && !ent.noHQ) {
      const b = await state.lists.bundleFor(ent.area);
      const k = b ? b.rows.findIndex(r => r[1] === 0 && b.jp[r[0]][0] === id) : -1;
      if (k >= 0) hq = rowOf(b, k);
    }
    if (state.focusId !== id) return;
    state.focus = {id, ent, hq};
    const now = $('panel-view').querySelector('#co-focus');
    if (now) now.innerHTML = ent ? focusCard(ctx(), ent, hq) : notFound(id);
  } catch (e) {
    const now = $('panel-view').querySelector('#co-focus');
    if (now && state.focusId === id) now.innerHTML = `<p class="hint">${esc(L('โหลดนิติบุคคลไม่สำเร็จ', 'The juristic person did not load'))}</p>`;
    partial('data/lists'); console.warn('Juristic person', id, e);
  }
}
const notFound = id => `<section class="section co-focus"><p class="hint">${esc(L(`ไม่พบเลข ${id} ในรายชื่อผู้จด VAT ไฟล์ 13 พ.ย. 2569`, `${id} is not on the VAT list of 13 Nov 2026`))}</p><p><button type="button" class="btn quiet" data-action="close-focus">${esc(L('ปิด', 'Close'))}</button></p></section>`;
/** A search hit: ten or more establishments open the national view; any other juristic person opens its head-office area with its card. */
async function openEntity(id, area) {
  if (!/^\d{13}$/.test(id || '')) return;
  try { await state.lists.loadMeta(); } catch {}
  if (state.listMulti.has(id)) { openCompany(id); return; }
  const a = String(area || '');
  state.focusId = id; state.focus = null; state.buildingId = '';
  const ix = state.index;
  if (a.length === 6 && ix.byCode.has(a)) { const i = ix.byCode.get(a); go('unit', {province: ix.units.p[i], district: ix.units.d[i], unit: i, keepFocus: true}); }
  else if (a.length === 4 && ix.districtByCode.has(a)) { const d = ix.districtByCode.get(a); go('district', {province: d.p, district: a, keepFocus: true}); }
  else { const p = ix.provinceByCode.get(a.padStart(2, '0')); if (p) go('province', {province: p.id, keepFocus: true}); else go('country', {keepFocus: true}); }
  $('panel-view').scrollTop = 0;
}
/** A name pressed in an area list: its card in place (the national view when it has ten or more establishments). */
function focusEntity(id) {
  if (state.listMulti.has(id)) { openCompany(id); return; }
  state.focusId = id; state.focus = null;
  save();
  const old = $('panel-view').querySelector('#co-focus');
  if (old) old.remove();
  fillFocus();
  for (const li of document.querySelectorAll('#co-area .co-row')) li.classList.toggle('is-focus', li.querySelector('[data-id]')?.dataset.id === id);
  $('panel-view').querySelector('#co-focus')?.scrollIntoView?.({block: 'start', behavior: reduced() ? 'auto' : 'smooth'});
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
  afterPanel();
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
  refreshScene();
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
  // 0.2.0: where the open province has matched buildings, their own 41-sample key (a different count, a different ramp).
  const bm = state.buildings?.model, here = state.level !== 'country' && state.buildings?.byProvince.get(state.province)?.length;
  const placeTitle = L('อาคารและสถานที่ · สถานประกอบการที่จด VAT (แห่ง)', 'Buildings and places · VAT establishments');
  const how = state.scene?.how;
  const openWord = how === 'near' ? L('อาคารใกล้หมุด', 'Building nearest the pin') : how === 'site' || how === 'area' ? L('อาคารของสถานที่ที่เปิด', 'The open place’s buildings') : L('อาคารที่เปิด', 'The open building');
  const openKey = openBuildingRecord() ? `<span class="co-open-key"><span class="co-open-swatch" aria-hidden="true"></span>${esc(openWord)}</span>` : '';
  // 0.4.0: from FILL_MAX_ZOOM the areas' colour is no longer drawn (the buildings are), so the legend keys only what is on the map.
  state.legendClose = Boolean(state.map && state.loaded && state.map.getZoom() >= FILL_MAX_ZOOM);
  if (state.legendClose && bm?.levels?.length && here) {
    $('legend-title').textContent = placeTitle;
    $('legend-body').innerHTML = `<div class="legend-block co-building-key">${rampLegendHTML(bm)}${openKey}</div>`;
    requestAnimationFrame(() => spaceTicks($('map-legend')));
    refitOnNewBox();
    return;
  }
  $('legend-title').textContent = model ? `${title} (${model.unit})` : title || '';
  $('legend-body').innerHTML = model?.levels?.length ? rampLegendHTML(model) : `<span class="hint">${esc(L('ไม่มีค่าที่นับได้', 'Nothing counted'))}</span>`;
  if (bm?.levels?.length && here) $('legend-body').insertAdjacentHTML('beforeend', `<div class="legend-block co-building-key"><span class="legend-title">${esc(placeTitle)}</span>${rampLegendHTML(bm)}${openKey}</div>`);
  requestAnimationFrame(() => spaceTicks($('map-legend')));
  refitOnNewBox();
}
/**
 * A tick whose label would touch its neighbour on its ramp's actual width steps aside (.ramp-tick.is-crowded), the
 * last one always stays (Commercial District js/app.js#spaceTicks; 0.4.2: the places' key at 393 px showed “42662”).
 */
function spaceTicks(root) {
  for (const ramp of root?.querySelectorAll('.ramp-ticks') || []) {
    const ticks = [...ramp.querySelectorAll('.ramp-tick')];
    ticks.forEach(t => t.classList.remove('is-crowded'));
    if (ticks.length < 3 || !ramp.offsetWidth) continue;
    const shown = [ticks[0]];
    for (const t of ticks.slice(1)) {
      const last = t === ticks.at(-1);
      while (shown.length > 1 && shown.at(-1).getBoundingClientRect().right + 4 > t.getBoundingClientRect().left) {
        if (!last) break;
        shown.pop().classList.add('is-crowded');
      }
      if (shown.at(-1).getBoundingClientRect().right + 4 > t.getBoundingClientRect().left && !last) { t.classList.add('is-crowded'); continue; }
      shown.push(t);
    }
  }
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
  for (const src of [SOURCES.buildingAreas, SOURCES.buildingPins]) flag(map, src, 'selected', bid, state.selBuilding);
  if (paintMap.quiet !== bid) { paintMap.quiet = bid; quietPins(map, bid); }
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
    const sel = openBuildingRecord()?.id;
    // Focus + quiet: with a place open only its own chip stays; the others are grey dots (js/maplayers.js#quietPins).
    const list = state.level === 'country' || !state.buildings ? [] : sel ? [openBuildingRecord()] : state.buildings.byProvince.get(state.province) || [];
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
// citymeter-shell 0.7.1 (2026-12-13): right after a release a large file can take tens of seconds to arrive, so each
// data file may take at least 90 s before the page gives up on it; the launch card then reloads the page once.
const DATA_WAIT_MS = 90000;
async function fetchJSON(url, {timeout = 30000} = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), Math.max(timeout, DATA_WAIT_MS));
  try {
    const r = await fetch(url, {signal: ctl.signal});
    if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.resource = url.split('?')[0]; e.status = r.status; throw e; }
    return await r.json();
  } catch (e) { e.resource ||= url.split('?')[0]; e.phase ||= 'data'; throw e; } finally { clearTimeout(timer); }
}
const PARTIAL = {
  'data/provinces.geojson': ['ขอบจังหวัด', 'แผนที่ไม่แสดงขอบจังหวัด ตารางและแผงข้อมูลยังใช้ได้', 'Province outlines', 'The map shows no province outlines; the panel and the table still work'],
  'data/series.json': ['อนุกรมเวลา', 'แผงไม่แสดงกราฟรายเดือนและรายปี', 'Time series', 'The panel shows no monthly or yearly charts'],
  'data/companies.json': ['รายชื่อนิติบุคคลหลายสาขา', 'ค้นหานิติบุคคลไม่ได้ ข้อมูลพื้นที่ยังใช้ได้', 'Multi-branch juristic persons', 'Juristic persons cannot be searched; the areas still work'],
  'data/buildings.json': ['อาคาร', 'แผนที่ไม่แสดงอาคาร 3 มิติ ข้อมูลพื้นที่ยังใช้ได้', 'Buildings', 'The map shows no 3D buildings; the areas still work'],
  'data/events': ['จดตั้งและจดเลิกรายพื้นที่', 'แผงอำเภอและตำบลไม่แสดงกราฟจดตั้งและจดเลิก รายชื่อยังใช้ได้', 'Registrations and dissolutions by area', 'District and subdistrict panels show no registration chart; the lists still work'],
  'data/industry': ['ประเภทธุรกิจรายพื้นที่', 'แผงอำเภอและตำบลไม่แสดงประเภทธุรกิจที่จดตั้งและจดเลิก ส่วนอื่นยังใช้ได้', 'Industries by area', 'District and subdistrict panels show no industries of the registrations; the rest still works'],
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
  const pins = {type: 'FeatureCollection', features: list.map(b => ({type: 'Feature', properties: {id: b.id, fill: b.fill}, geometry: {type: 'Point', coordinates: [b.lon, b.lat]}}))};
  const areas = {type: 'FeatureCollection', features: list.filter(b => b.area?.ring?.length >= 4).map(b => ({type: 'Feature', properties: {id: b.id}, geometry: {type: 'Polygon', coordinates: [b.area.ring]}}))};
  return {meta: json.meta, names: json.names, list, byId, byProvince: group(b => b.p), byDistrict: group(b => b.d), byUnit: group(b => b.u), byCompany, model,
    geo: {pins, areas}};
}
function loadBuildings() {
  if (state.buildings) return Promise.resolve(state.buildings);
  if (!state.index) return Promise.resolve(null);
  state.buildingsLoading ||= fetchJSON(`data/buildings.json${V}`).then(json => {
    state.buildings = decodeBuildings(json);
    keepDataNames(state.buildings.list.filter(b => !b.nameEn).map(b => b.name));
    if (state.map && state.loaded) setBuildings(state.map, state.buildings.geo);
    applyScene.joinKey = '';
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
  state.framed = ''; state.userCamera = false; state.placeReach = null;
  // A place opens in 3D, the family's way (Office, Hospital): the city's buildings and the place's own in its colour.
  if (!state.view3d) setView3d(true, {fit: false});
  update();
  openMobilePanel();
  $('panel-view').scrollTop = 0;
  frameBuilding(b);
}
/** Until the place's building is drawn: its point, at building zoom (frameScene takes over once it is known). */
function frameBuilding(b) {
  if (!state.map) return;
  state.lastFit = `building:${b.id}`;
  const t = state.scene;
  if (t?.refs?.length && frameScene(b, t)) return;
  state.map.easeTo({center: [b.lon, b.lat], zoom: b.area ? 15 : 17, pitch: state.view3d ? 60 : 0, bearing: state.view3d ? -28 : 0, padding: cameraPadding(), duration: reduced() ? 0 : 900});
}
function closeBuilding() { state.buildingId = ''; state.scene = null; state.framed = ''; state.framedFor = ''; update(); }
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
      if ((state.level === 'unit' || state.level === 'district') && !state.company && !openBuildingRecord()) { $('panel-view').innerHTML = state.level === 'unit' ? renderUnit(ctx(), state.unit) : renderDistrict(ctx(), state.district); afterPanel(); }
    }
    return json;
  }).catch(e => { state.framesLoading.delete(code); partial('frames'); console.warn('Outlines unavailable', code, e); });
  state.framesLoading.set(code, task);
  return task;
}

/* ---------- the open place in 3D (0.4.0): the family's massing, as Office and Hospital draw a venue ----------
 * Owner 2026-12-13 00:47, VERBATIM: “การแสดงอาคาร 3 มิติในแผนที่ควรดูตัวอย่างของ [Office · OFF-ECE3D3534D72] หรือ
 * [Hospital · CMH-13756] พวก venue บางแห่งบางประเภทที่ผูกหลายอาคารเป็น campus หรือ site ก็ให้แสดงตามนั้นด้วย”.
 * js/massing.js (Hospital's, as Hotel and Factory carry it) draws the city's buildings: the basemap's OpenStreetMap
 * buildings quiet everywhere from zoom 13, and round the open place a focus tier with rounded corners — CityMETER
 * Building V4 inside a CityMETER unit (data/building-units, js/shell/building-units.js). The open place is drawn in the
 * data colour (LDS map.activeLayer): the buildings at the points of its research site (its own demo's site), the
 * buildings inside the outline of an industrial estate or a campus, else the building its point falls in (every piece
 * of it), else the building nearest its point (js/shell/building-join.js). The x-ray keeps it visible behind taller
 * buildings and the camera looks at it from a two-point view (js/shell/camera.js), as the family does. */
const PLACE_REACH_M = 300, PLACE_REACH_FAR_M = 800, MAX_REFITS = 3;
const metresAt = lat => ({kx: 111320 * Math.cos((lat * Math.PI) / 180), ky: 110574});
function squareAround(lon, lat, m) {
  const {kx, ky} = metresAt(lat), dx = m / kx, dy = m / ky;
  return [[lon - dx, lat - dy], [lon + dx, lat - dy], [lon + dx, lat + dy], [lon - dx, lat + dy], [lon - dx, lat - dy]];
}
/** Half-size (m) of the square round a place that holds its point, its site's points and its outline, with a margin. */
function placeReach(b) {
  const {kx, ky} = metresAt(b.lat);
  const pts = [...(b.site?.pts || []), ...(b.area?.ring || []), ...(b.points || [])];
  const far = pts.length ? Math.max(...pts.map(([lon, lat]) => Math.max(Math.abs(lon - b.lon) * kx, Math.abs(lat - b.lat) * ky))) : 0;
  const reach = state.placeReach?.id === b.id ? state.placeReach.m : PLACE_REACH_M;
  return Math.max(reach, far ? far + 80 : 0);
}
function installScene(map) {
  state.massing?.dispose?.(); state.xray?.dispose?.();
  const palette = basemapPalette(theme());
  state.massing = installMassing(map, {
    beforeId: MASSING_BEFORE,
    colors: {quiet: palette.massingQuiet, focus: palette.massingFocus, ground: palette.ground, venue: cssVar('--map-active-layer') || undefined},
    tileUrl: t => (state.tileTemplate ? state.tileTemplate.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y) : ''),
    cmTileUrl, cmAttribution: CM_ATTRIBUTION,
    budget: state.budget.level === 'full' ? null : state.budget,
    onResult: () => { state.massingRead = state.massingFor; applyScene(); },
  });
  try { state.xray = installVenueXray(map, {beforeId: map.getLayer(VENUE_XRAY_BEFORE) ? VENUE_XRAY_BEFORE : undefined, colors: xrayColors()}); }
  catch (e) { state.xray = null; console.warn('X-ray', e); }
  state.join = null; applyScene.joinKey = ''; syncXray.key = ''; state.framed = '';
}
const xrayColors = () => ({fill: cssVar('--map-active-layer', '#347DA8'), stroke: cssVar('--map-selected-stroke', '#176B82')});
/** Ask the massing for the city round the open place (or none), once the province's CityMETER units are known. */
function refreshScene() {
  if (!state.loaded || !state.massing || !state.map) return;
  const b = openBuildingRecord();
  const regions = b ? [squareAround(b.lon, b.lat, placeReach(b))] : [];
  const codes = b?.p ? [b.p] : [];
  if (state.buildingUnits && codes.length) {
    state.buildingUnits.ensureMany(codes);
    if (!codes.every(c => state.buildingUnits.settled(c))) return; // its onLoad calls back
  }
  const zones = state.buildingUnits?.zonesFor(regions) || [];
  const center = state.map.getCenter();
  state.massingFor = b ? `${b.id}:${placeReach(b)}` : '';
  state.massing.update({regions, hosts: [], anchors: b ? [[b.lon, b.lat]] : [center.toArray()], zones, venues: placePoints(), enabled: true,
    // As Office: the city tier only in 3D; in plan view the place's own neighbourhood (focus tier) still draws.
    city: state.view3d, zoom: state.map.getZoom(), latitude: b ? b.lat : center.lat})?.catch(e => console.warn('Massing', e));
  applyScene();
}
/** The places' points as join rows (`<place id>#<n>`), inside the drawn pieces' box. */
function placeRows(pieces) {
  if (!pieces.length || !state.buildings) return [];
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of pieces) { const [a, b, c, d] = p.bbox; if (a < w) w = a; if (b < s) s = b; if (c > e) e = c; if (d > n) n = d; }
  const rows = [];
  for (const x of state.buildings.list) {
    (x.points || [[x.lon, x.lat]]).forEach(([lon, lat], i) => { if (lon >= w && lon <= e && lat >= s && lat <= n) rows.push({id: `${x.id}#${i}`, longitude: lon, latitude: lat}); });
  }
  return rows;
}
/** What the map draws as the open place: {key, refs, how: site|area|point|near|none|loading, n?}. */
function targetOf(b) {
  const pieces = state.massing?.buildings() || [], j = state.join;
  if (!j || !pieces.length) return {key: null, refs: [], how: 'loading'};
  const whole = keys => pieces.filter(p => keys.has(j.keyOfPiece.get(p.id))).map(p => p.id);
  if (b.area?.ring?.length >= 4) {
    const keys = new Set(pieces.filter(p => pointInRing(interiorOf(p.outer), b.area.ring)).map(p => j.keyOfPiece.get(p.id)));
    return {key: `area:${b.id}`, refs: whole(keys), how: 'area', n: keys.size};
  }
  if (b.site?.pts?.length) {
    const site = buildingsAtPoints(pieces, b.site.pts, j.keyOfPiece);
    if (site.refs.length) return {key: `site:${b.id}`, refs: site.refs, how: 'site', n: site.keys.length};
  }
  const pts = b.points || [[b.lon, b.lat]];
  for (let i = 0; i < pts.length; i++) {
    const key = j.byRow.get(`${b.id}#${i}`);
    if (key) return {key, refs: j.buildings.get(key)?.refs || [], how: 'point', n: 1};
  }
  const near = nearestBuilding(pieces, [b.lon, b.lat], {keyOfPiece: j.keyOfPiece, maxM: placeReach(b)});
  if (near?.key) return {key: near.key, refs: j.buildings.get(near.key)?.refs || whole(new Set([near.key])), how: 'near', n: 1, distanceM: near.distanceM};
  return {key: null, refs: [], how: state.massingRead === state.massingFor ? 'none' : 'loading'};
}
/** Join, highlight, x-ray, scene and camera of the open place; the panel follows what is drawn. */
function applyScene() {
  if (!state.loaded || !state.massing) return;
  const pieces = state.massing.buildings();
  const jk = `${state.massing.version}|${state.buildings ? state.buildings.list.length : 0}`;
  if (jk !== applyScene.joinKey) { applyScene.joinKey = jk; state.join = pieces.length ? joinBuildings(pieces, placeRows(pieces), []) : null; }
  const b = openBuildingRecord();
  const t = b ? targetOf(b) : null;
  state.scene = t;
  state.massing.setHighlight(t?.refs || []);
  const features = t?.refs?.length ? state.massing.featuresOf(t.refs) : [];
  const eye = state.view3d && features.length > 0;
  state.massing.setScene(eye ? 'eye' : 'default', eye ? features.flatMap(f => outerRings(f).map(ring => ({ring, height: Number(f.properties.height) || 3}))) : []);
  syncXray(features);
  if (b && t.how === 'none' && state.placeReach?.id !== b.id) { state.placeReach = {id: b.id, m: PLACE_REACH_FAR_M}; refreshScene(); return; }
  if (b && t.refs.length) frameScene(b, t);
  // The tallest drawn piece and where its height comes from (0.4.3, D35): a CityMETER building, an OSM building with the
  // CityMETER height of the same building (its own is OpenMapTiles' default), or OSM.
  const mine = t?.refs?.length ? pieces.filter(p => t.refs.includes(p.id)) : [];
  const tallest = mine.reduce((a, p) => ((Number(p.height) || 0) > (Number(a?.height) || 0) ? p : a), null);
  const top = tallest ? Number(tallest.height) || 0 : 0;
  const cm = mine.some(p => p.source === 'cm');
  const heightFrom = !tallest ? '' : tallest.source === 'cm' ? 'cm' : tallest.heightSource === 'cm' ? 'osm-cm' : 'osm';
  if (t) Object.assign(t, {heightM: top, cm, heightFrom});
  const sig = b ? `${b.id}|${t.how}|${t.n || 0}|${Math.round(top)}|${heightFrom}` : '';
  if (sig !== state.sceneSig) {
    state.sceneSig = sig;
    if (b) { const view = $('panel-view'), y = view.scrollTop; view.innerHTML = renderBuilding(ctx(), b); view.scrollTop = y; renderLegend(); }
  }
}
function syncXray(features) {
  const key = `${state.view3d}|${features.map(f => f.id).join(',')}|${state.massing?.version ?? 0}|${theme()}`;
  if (key !== syncXray.key) {
    syncXray.key = key;
    state.xray?.update(state.view3d ? features.map(f => ({type: 'Feature', geometry: f.geometry,
      properties: {display_height_m: Number(f.properties.height) || 3, display_base_m: Number(f.properties.base) || 0}})) : [], {colors: xrayColors()});
  }
  state.xray?.setEnabled(state.view3d);
}
/** The map's area not covered by the panel, the legend, the dock or the controls (CSS px inside the map). */
function visibleBox() {
  // Office js/app.js#visibleBox: below the toolbar, above the legend (or the phone's dock and open sheet), left of the
  // map controls where they reach into the box.
  const el = $('map'), r = el.getBoundingClientRect(), W = el.clientWidth, H = el.clientHeight;
  const shown = x => x && !x.hidden && x.offsetHeight > 0 && getComputedStyle(x).display !== 'none';
  const bar = document.querySelector('.map-toolbar');
  let top = (bar ? bar.getBoundingClientRect().bottom - r.top : 0) + 10;
  let bottom = H - 10;
  for (const x of [mobilePortrait() ? $('map-dock') : $('map-legend')]) if (shown(x)) bottom = Math.min(bottom, x.getBoundingClientRect().top - r.top - 10);
  if (mobilePortrait() && $('panel').classList.contains('is-open')) bottom = Math.min(bottom, $('panel').getBoundingClientRect().top - r.top - 10);
  let right = W - 12;
  const nav = el.querySelector('.maplibregl-ctrl-top-right');
  if (nav?.offsetWidth && nav.getBoundingClientRect().bottom - r.top > top) right = Math.min(right, nav.getBoundingClientRect().left - r.left - 8);
  const left = 12;
  if (bottom - top < 140) top = Math.max(4, bottom - 140);
  return {left, top, right: Math.max(left + 120, right), bottom: Math.max(top + 120, bottom)};
}
/** The two-point view of the open place (3D), or its plan (2D) — once per place and drawn shape, never after the user moved. */
function frameScene(b, t) {
  const map = state.map;
  if (!map || !t?.refs?.length) return false;
  const fk = `${b.id}|${t.key}|${t.refs.length}|${state.view3d}`;
  if (state.framed === fk || state.userCamera) return state.framed === fk;
  // A new shape for the same place (its buildings arrived or grew) turns the camera to it at most MAX_REFITS times (Office).
  const same = state.framedFor === `${b.id}|${state.view3d}`;
  if (same && state.refits >= MAX_REFITS) return false;
  state.refits = same ? state.refits + 1 : 0;
  state.framedFor = `${b.id}|${state.view3d}`;
  state.framed = fk;
  const points = [...state.massing.fitPointsOf(t.refs, 18), ...(t.how === 'near' ? [[b.lon, b.lat, 0]] : [])];
  const box = visibleBox(), W = map.getContainer().clientWidth, H = map.getContainer().clientHeight;
  state.framedBox = box;
  if (!state.view3d) {
    const bounds = points.reduce((acc, q) => acc.extend([q[0], q[1]]), new maplibregl.LngLatBounds([points[0][0], points[0][1]], [points[0][0], points[0][1]]));
    fitPitched(map, bounds, {preset: 'plan', padding: {top: box.top, left: box.left, right: W - box.right, bottom: H - box.bottom}, maxZoom: BUILDING_MAX_ZOOM, minZoom: b.area ? 13 : 14, animate: !reduced()});
    return true;
  }
  const rings = state.massing.featuresOf(t.refs).flatMap(f => outerRings(f));
  const obstacles = state.massing.obstaclesNear([b.lon, b.lat], 400, t.refs) || [];
  const bearing = twoPointBearing(rings, map.getBearing(), obstacles);
  fitBuilding(map, points, {box, bearing, alternates: [180, 90, -90].map(d => bearing + d), maxZoom: t.how === 'near' ? BUILDING_MAX_ZOOM - 1 : BUILDING_MAX_ZOOM, minZoom: b.area ? 13 : undefined, animate: !reduced()});
  return true;
}
/** The free box changed after the place was framed (the legend gave way to the places' key): frame it again (Office). */
function refitOnNewBox() {
  const b = openBuildingRecord(), t = state.scene, f = state.framedBox;
  if (!b || !t?.refs?.length || !f || !state.framed || state.userCamera || state.refits >= MAX_REFITS) return;
  const n = visibleBox();
  if (Math.max(Math.abs(n.top - f.top), Math.abs(n.bottom - f.bottom), Math.abs(n.left - f.left), Math.abs(n.right - f.right)) < 8) return;
  state.framed = '';
  frameScene(b, t);
}
/** 2D ↔ 3D: the columns of the areas, the city's buildings and the open place's view. */
function setView3d(on, {fit = true} = {}) {
  state.view3d = on;
  $('toggle-3d').setAttribute('aria-pressed', String(on));
  $('map').closest('.map-panel').classList.toggle('is-3d', on);
  if (state.map && state.loaded) applyColumns();
  const b = openBuildingRecord();
  state.framed = '';
  if (fit) { if (b) { state.userCamera = false; frameBuilding(b); } else fitView(); }
  refreshScene();
  save();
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
    installScene(map);
    paintMap.quiet = undefined;
    state.selBuilding = null; state.hoverBuilding = null;
    state.loaded = true;
    state.shownFrame = ''; state.selUnit = null; state.hoverUnit = null; state.openProvince = null; state.hoverProvince = null;
    paintMap({fit: false});
    // The massing asks for its buildings once the style is in (a place opened before the map loaded, or a new theme).
    refreshScene();
  });
  map.on('load', () => { if (!state.lastFit) fitView(); window.dispatchEvent(new CustomEvent('citymeter:map-ready')); });
  map.on('moveend', keepThailandInView);
  map.on('zoomend', () => { if ((state.level !== 'country' && map.getZoom() >= BUILDING_CLOSE) !== state.columnsClose) applyColumns(); });
  map.on('movestart', e => { if (e.originalEvent) state.userCamera = true; });
  map.on('zoomend', () => { if ((map.getZoom() >= FILL_MAX_ZOOM) !== state.legendClose) renderLegend(); });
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
    spaceTicks(legend);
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
  const layers = [LAYERS.buildingPins].filter(l => state.map.getLayer(l));
  const f = layers.length ? state.map.queryRenderedFeatures(point, {layers})[0] : null;
  if (f) return state.buildings?.byId.get(String(f.properties.id)) || null;
  // A drawn building of the massing that holds a place's point (or is the open place's) opens that place.
  const piece = state.massing?.hitTest(point);
  if (!piece || !state.join) return null;
  const key = state.join.keyOfPiece.get(piece.id);
  if (state.scene?.refs?.includes(piece.id)) return openBuildingRecord();
  const row = (state.join.byBuilding.get(key) || [])[0];
  return row ? state.buildings?.byId.get(String(row.id).split('#')[0]) || null : null;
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
    case 'open-entity': openEntity(id, b.dataset.area); break;
    case 'focus-entity': focusEntity(id); break;
    case 'close-focus': state.focusId = ''; state.focus = null; update(); break;
    case 'list-tab': state.listUI = {...state.listUI, tab: id, shown: PAGE}; renderAreaBody({focus: `[data-action="list-tab"][data-id="${id}"]`}); break;
    case 'ind-year': state.listUI = {...state.listUI, indYear: id}; renderAreaBody({focus: `[data-action="ind-year"][data-id="${id}"]`}); break;
    case 'list-more': state.listUI = {...state.listUI, shown: state.listUI.shown + PAGE}; renderAreaResults(); break;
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
  let k = 0;
  const hitHTML = h => {
    const ix = state.index;
    let label = '', sub = '', act = '', id = h.id, lang = '';
    if (h.kind === 'P') { label = provinceName(ix.provinceById.get(h.id)); act = 'open-province'; }
    else if (h.kind === 'D') { const d = ix.districtByCode.get(h.id); label = districtName(d, {word: true}); sub = provinceName(ix.provinceById.get(d.p)); act = 'open-district'; lang = EN && !d.en ? 'th' : ''; }
    else if (h.kind === 'S') { label = unitName(ix, h.id, {word: true}); const d = ix.districtByCode.get(ix.units.d[h.id]); sub = `${districtName(d)} · ${provinceName(ix.provinceById.get(ix.units.p[h.id]))}`; act = 'open-unit'; lang = EN && !ix.units.en[h.id] ? 'th' : ''; }
    else { const c = state.companies.byId.get(h.id); label = c.n; sub = `${num(c.est)} ${L('สถานประกอบการ', 'establishments')}`; act = 'open-company'; lang = 'th'; }
    return `<li role="option" id="hit-${k++}"><button type="button" data-action="${act}" data-id="${esc(id)}"><span${lang ? ` lang="${lang}" translate="no"` : ''}>${esc(label)}</span><span class="hint">${esc(kindWord[h.kind])}${sub ? ` · ${esc(sub)}` : ''}</span></button></li>`;
  };
  // 0.4.8: any of the 761,276 juristic persons by the start of its name or its 13 digits (data/lists/s and i)
  const entityHTML = e => {
    const where = areaWhere(state.index, e.area);
    const est = e.est === 1 ? L('1 สถานประกอบการ', '1 establishment') : `${num(e.est)} ${L('สถานประกอบการ', 'establishments')}`;
    return `<li role="option" id="hit-${k++}"><button type="button" data-action="open-entity" data-id="${esc(e.id)}" data-area="${esc(e.area)}"><span lang="th" translate="no">${esc(e.name)}</span><span class="hint">${esc(kindWord.C)} · ${esc(est)}${where ? ` · ${e.noHQ ? esc(L('แห่งแรกที่', 'first at')) + ' ' : ''}<span${EN ? ' lang="th" translate="no"' : ''}>${esc(where)}</span>` : ''}</span></button></li>`;
  };
  let token = 0, timer = 0;
  const run = () => {
    const q = input.value;
    clearTimeout(timer);
    if (!q.trim()) { close(); return; }
    const hits = search(state.index, q, {companies: state.companies?.list, limit: 8});
    k = 0;
    const sync = hits.map(hitHTML).join('');
    const digits = q.replace(/[\s-]/g, '');
    const wantNames = Boolean(state.lists) && (queryKey(q).length >= 2 || /^\d{13}$/.test(digits));
    const my = ++token;
    list.innerHTML = sync + (wantNames ? `<li class="hint">${esc(L('กำลังค้นรายชื่อนิติบุคคล…', 'Searching the juristic persons…'))}</li>` : sync ? '' : `<li class="hint">${esc(L('ไม่พบชื่อนี้ · พิมพ์ชื่อนิติบุคคลอย่างน้อย 2 ตัวอักษร', 'No match · type at least 2 letters of a name'))}</li>`);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    if (!wantNames) return;
    timer = setTimeout(() => state.lists.search(q, {limit: 10}).then(res => {
      if (my !== token) return;
      const seen = new Set(hits.filter(h => h.kind === 'C').map(h => h.id));
      const extra = res.hits.filter(e => !seen.has(e.id)).map(entityHTML).join('');
      let tail = '';
      if (res.short) tail = L('ชื่อขึ้นต้นแบบนี้มีมาก พิมพ์ต่ออีกนิดเพื่อค้นนิติบุคคล', 'Many names start like this; type a little more to search the juristic persons');
      else if (!extra && !sync) tail = L('ไม่พบชื่อนี้ในรายชื่อผู้จด VAT', 'No juristic person of the VAT list starts with this name');
      else if (res.total > 10) tail = L(`พบ ${num(res.total)} รายชื่อที่ขึ้นต้นแบบนี้ แสดง 10 รายที่มีสถานประกอบการมากที่สุด พิมพ์ต่อเพื่อให้แคบลง`, `${num(res.total)} names start like this; the 10 with the most establishments are shown — type more to narrow`);
      list.innerHTML = sync + extra + (tail ? `<li class="hint">${esc(tail)}</li>` : '');
    }).catch(e => {
      if (my !== token) return;
      list.innerHTML = sync + `<li class="hint">${esc(L('ค้นรายชื่อนิติบุคคลไม่สำเร็จ ลองอีกครั้ง', 'The juristic persons could not be searched; try again'))}</li>`;
      console.warn('Name search', e);
    }), 160);
  };
  input.addEventListener('focus', () => { state.lists?.loadMeta().catch(() => {}); loadCompanies().then(() => { if (input.value.trim()) run(); }); }, {once: true});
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
  $('toggle-3d').onclick = () => setView3d(!state.view3d, {fit: true});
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
  wireAreaList();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if ($('theme').value === 'auto') applyTheme(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || $('usage-help').open || e.target.closest('input, select, textarea')) return;
    if (state.focusId) { state.focusId = ''; state.focus = null; update(); return; }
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
    state.lists = createListStore({fetchJSON, version: RELEASE});
    state.lists.loadMeta().then(m => {
      state.listsMeta = m; state.listMulti = new Set(m.multi || []);
      if (!state.company && !openBuildingRecord() && (state.level === 'country' || state.level === 'province')) update();
    }).catch(e => { partial('data/lists'); console.warn('Lists', e); });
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
    window.dispatchEvent(new CustomEvent('citymeter:load-error', {detail: {message: L('โหลดข้อมูลนิติบุคคลไม่สำเร็จ กรุณาลองใหม่', 'The data did not load; please try again'), resource: e.resource, status: e.status, phase: e.phase || 'startup', diagnostic: e.message, error: e}}));
    console.error(e);
  }
}
async function startMap() {
  // The massing re-reads the basemap's own tiles (its TileJSON names them) and CityMETER Building V4 per CityMETER unit.
  fetch(TILEJSON_URL).then(r => r.json()).then(j => { state.tileTemplate = j.tiles?.[0] || ''; refreshScene(); }).catch(e => { partial('basemap'); console.warn('TileJSON', e); });
  state.buildingUnits = createBuildingUnitStore({fetchJSON, version: RELEASE, onLoad: () => refreshScene(), onError: (code, e) => console.warn('Building units', code, e)});
  state.buildingUnits.loadIndex();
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
