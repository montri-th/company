/**
 * CityMETER · Company — juristic persons registered and dissolved, as trend data (0.6.0). Pure: no DOM, no fetch.
 *
 * Two inputs, one reading. The country and the provinces come from the page's trend file
 * `data/trend/companies.json` (`citymeter-trend/1`, the hub's docs/time-series/trend.schema.json; written by
 * scripts/build/trend.mjs from data/series.json). A district has no file of that kind of its own: its months are in the
 * province file of 0.5.0 (`data/events/<ABBR>.json`, 571 KB for the 928 districts), and `eventsTrendDoc` turns that
 * file into the same `citymeter-trend/1` document in memory — the same months as a trend file would hold in 3.3 MB, or
 * in 77 more files of a family that may publish 20,000. Both documents are read by the shared module
 * (js/shell/trend.js `direction`: the latest 12 months against the 12 before, ±2 % is ทรงตัว), so the map, the finding,
 * the ranking and the panel of every level say the same numbers.
 *
 * `data/trend/companies-district-readings.json` (scripts/build/trend.mjs) holds that reading for every district — the two
 * 12-month counts of each part and the word — so the country can rank districts and a province can colour them without
 * reading 77 province files. It is not a trend file (no periods): tests/trend.test.js recounts it from data/events with
 * the functions below (0 differences).
 *
 * What is counted: every juristic person registered or dissolved at the Department of Business Development, not only
 * VAT registrants — never added to a VAT count of the page. A month the files could not fully count is `no_data`, never 0.
 */
import {direction, isMeasured, TREND_SCHEMA} from './shell/trend.js';

export const TREND_FILE = 'data/trend/companies.json';
export const TREND_ID = 'companies';
export const READINGS_FILE = 'data/trend/companies-district-readings.json';
export const READINGS_SCHEMA = 'citymeter-company-readings/1';
/** The flows of the measure, as the trend files of the family name them (Administrative Area's `companies`). */
export const PARTS = Object.freeze([
  Object.freeze({id: 'new', th: 'จดใหม่', en: 'Registered', sign: 1}),
  Object.freeze({id: 'dissolved', th: 'เลิก', en: 'Dissolved', sign: -1}),
]);
/**
 * A percentage of a small base misleads (1 against 2 is −50 %): the page has printed one only from 20 since 0.5.0
 * (js/panel.js). The map follows the same rule: an area with fewer than 20 in the 12 months before takes no colour of a
 * percentage (EVID-05 `suppressed`: the value is withheld under a threshold; the counts themselves are shown).
 */
export const PCT_MIN_BASE = 20;
const STATES = Object.freeze(['up', 'flat', 'down', 'insufficient']);

/** A trend file is usable when it is the contract and names this measure. */
export const validTrend = doc => doc?.schema === TREND_SCHEMA && doc.measure?.id === TREND_ID && doc.areas && typeof doc.areas === 'object';

const point = (period, value, part, gap) => (gap || !Number.isFinite(value) ? [period, null, 'no_data', part]
  : [period, value, value === 0 ? 'measured_zero' : 'measured', part]);

/**
 * One province's districts as a `citymeter-trend/1` document: areas `<ABBR>/D/<code>` (a value a month, Jan 2022 to the
 * last month of the files) and the province `<ABBR>` itself — its districts plus its events that name no district, the
 * same sum as the province of the trend file (data/series.json since 0.5.0). `base` is the page's trend file: the
 * measure, the display and the reading rule are its own, so a district is read exactly as its province is.
 */
export function eventsTrendDoc(file, base) {
  if (!file || !Array.isArray(file.months) || !file.d || !validTrend(base)) return null;
  const months = file.months, abbr = file.p;
  const gap = {new: new Set(), dissolved: new Set()};
  for (const g of file.incomplete || []) gap[g.event === 'registration' ? 'new' : 'dissolved'].add(g.month);
  const rows = (arr, part) => months.map((m, i) => point(m, arr?.[i], part, gap[part].has(m)));
  const areas = {}, parents = {};
  const sum = [months.map(() => 0), months.map(() => 0)];
  const blank = [months.map(() => false), months.map(() => false)];
  const add = pair => [0, 1].forEach(k => months.forEach((_, i) => { const v = pair?.[k]?.[i]; if (Number.isFinite(v)) sum[k][i] += v; else blank[k][i] = true; }));
  for (const code of Object.keys(file.d).sort()) {
    const pair = file.d[code];
    areas[`${abbr}/D/${code}`] = [...rows(pair[0], 'new'), ...rows(pair[1], 'dissolved')];
    parents[`${abbr}/D/${code}`] = abbr;
    add(pair);
  }
  if (file.po) add(file.po);
  const total = k => sum[k].map((v, i) => (blank[k][i] ? null : v));
  areas[abbr] = [...rows(total(0), 'new'), ...rows(total(1), 'dissolved')];
  const segment = base.segments?.at(-1) || {};
  return {
    schema: TREND_SCHEMA,
    measure: base.measure,
    source: base.source,
    time: {mode: 'MONTH', grain: 'month', start: months[0], end: months.at(-1), preliminaryFrom: null, calendar: 'gregorian'},
    boundary: {level: 'D', version: base.boundary?.version || ''},
    segments: [{id: segment.id || 'dbd', from: months[0], to: months.at(-1), definition: segment.definition || base.measure.th, ...(segment.definitionEn ? {definitionEn: segment.definitionEn} : {})}],
    areas, parents,
    display: {...base.display, question: 'อำเภอนี้มีนิติบุคคลจดใหม่และเลิกมากหรือน้อยกว่าปีก่อน', questionEn: 'Are more juristic persons registered and dissolved in this district than the year before'},
    direction: base.direction,
  };
}

/** The address of a place in a trend document: TH, a province code, or a district `KKN/D/4001`. */
export const trendAt = ({province = '', district = ''} = {}) => (district && province ? `${province}/D/${district}` : province || 'TH');

/**
 * A reading in the few fields the map, the finding and the rankings use: {state, latest, base, delta, pct, pairs, span}.
 * `state` is the shared module's word (up · flat · down · insufficient); `pct` only between two positive counts (its
 * rule since 0.7.4); `span` the months compared.
 */
export function compactReading(d) {
  if (!d || !['up', 'flat', 'down'].includes(d.state)) return {state: 'insufficient', latest: null, base: null, delta: null, pct: null, pairs: d?.pairs ?? 0, span: null};
  return {state: d.state, latest: d.latest.value, base: d.base.value, delta: d.delta, pct: Number.isFinite(d.pct) ? d.pct : null, pairs: d.pairs,
    span: {base: [d.base.start, d.base.end], latest: [d.latest.start, d.latest.end]}};
}
/** Both parts of one area of a trend document: {new, dissolved}. */
export const readingOf = (doc, at) => Object.fromEntries(PARTS.map(p => [p.id, compactReading(doc?.areas?.[at] ? direction(doc, at, {part: p.id}) : null)]));

/** One part of an area read over the very months of another reading — the parent beside its child (`span` of `compactReading`). */
export const readingOver = (doc, at, part, span) => compactReading(doc?.areas?.[at] && span ? direction(doc, at, {part, span: {start: span.base[0], end: span.latest[1]}}) : null);

/** The signed change in percent that colours an area, or null where the base is too small or nothing was read. */
export function changePct(r, {minBase = PCT_MIN_BASE} = {}) {
  if (!r || r.state === 'insufficient' || !(r.base >= minBase)) return null;
  return ((r.latest - r.base) / r.base) * 100;
}
/** up · flat · down as the shared module reads it, `small` under the base that carries a percentage, `insufficient`. */
export function classOf(r, {minBase = PCT_MIN_BASE} = {}) {
  if (!r || r.state === 'insufficient') return 'insufficient';
  return r.base >= minBase ? r.state : 'small';
}
/** Areas by class: {up, flat, down, small, insufficient}, each a list of [id, reading] in the order given. */
export function groupsOf(entries, opts) {
  const out = {up: [], flat: [], down: [], small: [], insufficient: []};
  for (const [id, r] of entries) out[classOf(r, opts)].push([id, r]);
  return out;
}

/* ---------- data/trend/companies-district-readings.json: the reading of every district ---------- */
const windowOf = r => (r.span ? [r.span.base, r.span.latest] : null);
/**
 * The readings of the districts of one or more province documents as the file's object. Every district of a part is
 * read over the same months (a blank month is blank in every district), so the file states the months once; a build
 * that finds a district read over other months stops.
 */
export function readingsFile(docs, {built = '', release = ''} = {}) {
  const d = {}, windows = {};
  let rule = null;
  for (const doc of docs) {
    rule ||= {rule: doc.direction.rule, flatPct: doc.direction.flatPct, minMeasured: doc.direction.minMeasured};
    for (const at of Object.keys(doc.areas)) {
      const m = /^[A-Z]{2,4}\/D\/(\d{4})$/.exec(at);
      if (!m) continue;
      const r = readingOf(doc, at);
      const cell = [];
      for (const p of PARTS) {
        const x = r[p.id];
        if (x.state !== 'insufficient') {
          if (x.pairs !== 12) throw new Error(`${at} ${p.id}: ${x.pairs} months compared, 12 expected`);
          const w = JSON.stringify(windowOf(x));
          if (windows[p.id] && JSON.stringify(windows[p.id]) !== w) throw new Error(`${at} ${p.id}: read over ${w}, others over ${JSON.stringify(windows[p.id])}`);
          windows[p.id] ||= windowOf(x);
        }
        cell.push(x.latest, x.base, STATES.indexOf(x.state));
      }
      if (d[m[1]]) throw new Error(`District ${m[1]} twice`);
      d[m[1]] = cell;
    }
  }
  return {schema: READINGS_SCHEMA, measure: TREND_ID, built, release, ...rule, states: [...STATES],
    windows: Object.fromEntries(PARTS.map(p => [p.id, windows[p.id] ? {base: windows[p.id][0], latest: windows[p.id][1]} : null])),
    columns: PARTS.flatMap(p => [`${p.id}.latest`, `${p.id}.base`, `${p.id}.state`]),
    d: Object.fromEntries(Object.keys(d).sort().map(k => [k, d[k]]))};
}
/** The file as the page reads it: Map district code → {new, dissolved} in the shape of `compactReading`; null for another shape. */
export function decodeReadings(json) {
  if (json?.schema !== READINGS_SCHEMA || json.measure !== TREND_ID || !json.d || !Array.isArray(json.states)) return null;
  const by = new Map();
  for (const [code, cell] of Object.entries(json.d)) {
    const rec = {};
    PARTS.forEach((p, k) => {
      const latest = cell[3 * k], base = cell[3 * k + 1], state = json.states[cell[3 * k + 2]] || 'insufficient', w = json.windows?.[p.id];
      rec[p.id] = state === 'insufficient' || !w ? {state: 'insufficient', latest: null, base: null, delta: null, pct: null, pairs: 0, span: null}
        : {state, latest, base, delta: latest - base, pct: base > 0 && latest > 0 ? ((latest - base) / base) * 100 : null, pairs: 12, span: {base: w.base, latest: w.latest}};
    });
    by.set(code, rec);
  }
  return {built: json.built || '', windows: json.windows || {}, flatPct: json.flatPct ?? 2, by};
}

export {isMeasured};
