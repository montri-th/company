/**
 * CityMETER · Company — every VAT establishment of an area, a name search over every juristic person, and founding
 * years (release 0.4.8, data/lists, written by scripts/build/lists.py).
 *
 * Owner 2026-12-13 21:05, VERBATIM: “1. นิติบุคคลสามารถแสดง timeseries ตามปีที่จดทะเบียนจัดตั้ง หรือ เลิกกิจการได้ด้วยมั้ย หรือ
 * ตามวันเวลาที่จด VAT จดเลิก … 3. ทำไมค้นชื่อบริษัทจึงไม่พบหลายแห่ง 4. ในพื้นที่ที่เล็กที่สุดเช่นตำบล ควรจะแสดง รายชื่อนิติบุคคลในนั้นได้
 * ครบทุกรายชื่อด้วยมั้ย ถ้าทำได้ ขอให้ทำเลย”
 *
 * Files (all read on demand, never at start):
 *   meta.json        bundles, the district → bundle map, the search manifest, the number files, founding years
 *   a/<bundle>.json  {keys, jp: [[id13, text, f]], rows: [[jp, branch, area, vatYYYYMMDD]], bn/b, c, pls/pl}
 *   s/<n>.json       {e: [[text, f, id13, area, est, branchAreas?]]} sorted by the name key
 *   i/<n>.json       {g: {first 7 digits: [base-36 deltas of digits 8–12, two base-36 characters of bundle per number]}}
 * `f` 0–3 = the legal form of js/measures.js FORMS and `text` is the name without its legal-form words; f + 10 = the
 * full name as registered (it did not split exactly). `area` = a subdistrict (6 digits), a district (4 digits, the
 * row names only its district) or a province (2 digits); a negative area in the search = no head-office row.
 */
const BASE = 'data/lists/';
export const FORM_TEXT = Object.freeze([['บริษัท ', ' จำกัด'], ['บริษัท ', ' จำกัด (มหาชน)'], ['ห้างหุ้นส่วนจำกัด ', ''], ['ห้างหุ้นส่วนสามัญนิติบุคคล ', '']]);
export const PAGE = 50;

/** The search key (scripts/build/lists.py#norm): NFC, lower case, Thai letters, marks and digits, Latin letters and digits. */
export const norm = s => String(s ?? '').normalize('NFC').toLowerCase().replace(/[^0-9a-zก-๛]/g, '');
/** A question → the key of the shards: legal-form words at either end are not part of a name's key. */
export function queryKey(q) {
  return norm(q)
    .replace(/^(บริษัทมหาชนจำกัด|บริษัท|บจก|บมจ|ห้างหุ้นส่วนจำกัด|หจก|ห้างหุ้นส่วนสามัญนิติบุคคล|หสน)/, '')
    .replace(/(จำกัดมหาชน|จำกัด|มหาชน|companylimited|coltd|limited|ltd)$/, '');
}
/** The name key of a table entry (a full name loses its legal-form word as the build does). */
export const keyOf = (text, f) => norm(f >= 10 ? String(text).replace(/^(บริษัท|ห้างหุ้นส่วนจำกัด|ห้างหุ้นส่วนสามัญนิติบุคคล)/, '') : text);
/** The registered name: legal-form words around the text, or the text itself when it is the full name. */
export const fullName = (text, f) => (f >= 10 ? String(text) : `${FORM_TEXT[f][0]}${text}${FORM_TEXT[f][1]}`);
export const formIndex = f => (f >= 10 ? f - 10 : f);

/**
 * Founding year (Christian era) of a DBD registration number: digits 5–7 are the Buddhist-era year of registration
 * minus 2000 (0105537086432 → 2537 → 1994). null for a number of another pattern: a Revenue Department number
 * (digits 2–3 “99”, foreign companies acting in Thailand), a legal-form digit other than 2, 3, 5 or 7, or a year outside
 * 2400–2569 BE (scripts/build/lists.py#founded_year; DATA_METHOD.md §10).
 */
export function foundedYear(id) {
  const s = String(id ?? '');
  if (!/^\d{13}$/.test(s) || s.slice(1, 3) === '99' || !'2357'.includes(s[3])) return null;
  const be = 2000 + Number(s.slice(4, 7));
  return be >= 2400 && be <= 2569 ? be - 543 : null;
}
/** 20150902 → {y: 2015, m: 9, d: 2}; 0 → null. */
export const dateParts = n => (n > 0 ? {y: Math.floor(n / 10000), m: Math.floor(n / 100) % 100, d: n % 100} : null);

/** The district (4 digits) an area code belongs to, or '' for a province-only row. */
export const districtOfArea = a => { const s = String(Math.abs(a)); return s.length === 6 ? s.slice(0, 4) : s.length === 4 ? s : ''; };

/** The search files a key needs: {files: [n…]} or {short: true} when the key is too broad to read in one file. */
export function shardFiles(manifest, key) {
  if (!key) return {short: true};
  let best = null;
  const exact = [];
  for (const [p, file, isExact] of manifest) {
    if (isExact) { if (key === p) exact.push(file); continue; }
    if (key.startsWith(p) && (!best || p.length > best[0].length)) best = [p, file];
  }
  if (best || exact.length) return {files: [...new Set([...(best ? [best[1]] : []), ...exact])]};
  const wider = [...new Set(manifest.filter(([p]) => p.startsWith(key)).map(([, file]) => file))];
  if (!wider.length) return {files: []};
  return wider.length <= 2 ? {files: wider} : {short: true};
}

/** One group of the number files: the bundle index of `id`, or -1. */
export function bundleOfNumber(group, id) {
  if (!group) return -1;
  const [deltas, bundles] = group;
  const want = Number(String(id).slice(7, 12));
  let run = 0, k = 0;
  for (const d of deltas.split(',')) {
    run += parseInt(d, 36);
    if (run === want) return parseInt(bundles.substr(2 * k, 2), 36);
    if (run > want) return -1;
    k++;
  }
  return -1;
}

/** The rows of a bundle that stand in an area: a subdistrict (6 digits), or a district with its subdistricts. */
export function rowsIn(bundle, {unit = '', district = ''} = {}) {
  if (!bundle) return [];
  const out = [];
  const u = unit ? Number(unit) : null, d = district ? Number(district) : null;
  bundle.rows.forEach((r, k) => {
    const a = r[2];
    if (u != null ? a === u : d != null && (a === d || Math.floor(a / 100) === d)) out.push(k);
  });
  return out;
}
/** A row of a bundle as the panel reads it. */
export function rowOf(bundle, k) {
  const [j, br, area, vat] = bundle.rows[k];
  const [id, text, f] = bundle.jp[j];
  const key = String(k);
  const pl = bundle.pl?.[key];
  return {k, id, text, f, name: fullName(text, f), br, area, vat, founded: foundedYear(id),
    building: bundle.b?.[key] != null ? bundle.bn[bundle.b[key]] : '', closed: bundle.c?.[key] || 0, place: pl != null ? bundle.pls[pl] : ''};
}

const collator = typeof Intl !== 'undefined' ? new Intl.Collator('th') : null;
/** Filter, order and count the rows of an area: tab hq | br | all; sort name | founded | vat. */
export function listView(bundle, ks, {tab = 'hq', filter = '', sort = 'name'} = {}) {
  const all = ks.map(k => rowOf(bundle, k));
  const counts = {hq: 0, br: 0, all: all.length, closed: 0};
  for (const r of all) { if (r.br === 0) counts.hq++; else counts.br++; if (r.closed) counts.closed++; }
  let rows = tab === 'hq' ? all.filter(r => r.br === 0) : tab === 'br' ? all.filter(r => r.br !== 0) : tab === 'closed' ? all.filter(r => r.closed) : all;
  const q = norm(filter), digits = String(filter || '').replace(/\D/g, '');
  if (q) rows = rows.filter(r => keyOf(r.text, r.f).includes(queryKey(filter) || q) || norm(r.building).includes(q) || (digits.length >= 4 && r.id.includes(digits)));
  const byName = (a, b) => (collator ? collator.compare(a.text, b.text) : (a.text < b.text ? -1 : a.text > b.text ? 1 : 0)) || a.br - b.br;
  if (sort === 'founded') rows.sort((a, b) => (b.founded ?? -1) - (a.founded ?? -1) || byName(a, b));
  else if (sort === 'vat') rows.sort((a, b) => b.vat - a.vat || byName(a, b));
  else rows.sort(byName);
  return {rows, counts};
}

/** Yearly series of an area from its rows: VAT years (head offices, branches) 1992–2026 and founding years 1980–2026. */
export function areaSeries(bundle, ks) {
  const vatYears = [], foundedYears = [];
  for (let y = 1992; y <= 2026; y++) vatYears.push(y);
  for (let y = 1980; y <= 2026; y++) foundedYears.push(y);
  const hq = vatYears.map(() => 0), br = vatYears.map(() => 0), fd = foundedYears.map(() => 0);
  let before = 0, unknown = 0, noVat = 0;
  for (const k of ks) {
    const [j, b, , vat] = bundle.rows[k];
    const y = Math.floor(vat / 10000);
    if (y >= 1992 && y <= 2026) (b === 0 ? hq : br)[y - 1992]++; else noVat++;
    if (b === 0) {
      const fy = foundedYear(bundle.jp[j][0]);
      if (fy == null) unknown++; else if (fy < 1980) before++; else fd[fy - 1980]++;
    }
  }
  return {vatYears, hq, br, noVat, foundedYears, founded: fd, before, unknown};
}

/**
 * DBD registrations and dissolutions of an area (0.5.0) from its province file data/events/<ABBR>.json (scripts/build/events.py):
 * a district → one value a month (Jan 2022 to the last month of the files); a subdistrict → one a year (2022 to the year of
 * the last month, `partial` when that month is not December). A month the files could not fully count stays a gap (null)
 * and is listed in `gaps`; an area with no event in the files is zero (counted, none found). `notMatched` counts the events
 * of the wider area that name no district (district view) or no subdistrict (subdistrict view): they are in the wider total only.
 */
export function areaEvents(file, key) {
  if (!file || !Array.isArray(file.months) || !key || (key.length !== 4 && key.length !== 6)) return null;
  const district = key.length === 4;
  const gaps = (file.incomplete || []).map(g => ({month: g.month, event: g.event, rows: g.rowsNotCounted}));
  const blank = n => [Array(n).fill(0), Array(n).fill(0)];
  const sum = arr => arr.reduce((t, v) => t + (Number.isFinite(v) ? v : 0), 0);
  if (district) {
    const n = file.months.length;
    const arr = file.d?.[key] || blank(n);
    const up = arr[0].slice(), down = arr[1].slice();
    for (const g of gaps) { const i = file.months.indexOf(g.month); if (i >= 0) (g.event === 'registration' ? up : down)[i] = null; }
    const po = file.po;
    return {kind: 'month', labels: file.months.slice(), up, down, gaps, last: file.months[n - 1],
      notMatched: po ? {level: 'district', registration: sum(po[0]), dissolution: sum(po[1])} : null};
  }
  const years = (file.years || []).slice();
  const arr = file.s?.[key] || blank(years.length);
  const last = file.months[file.months.length - 1];
  const dn = file.dn?.[key.slice(0, 4)];
  return {kind: 'year', labels: years, up: arr[0].slice(), down: arr[1].slice(), gaps, last,
    partial: last && !last.endsWith('-12') ? last : '',
    notMatched: dn ? {level: 'subdistrict', registration: sum(dn[0]), dissolution: sum(dn[1])} : null};
}

/** DBD registrations and dissolutions of a district or a subdistrict by TSIC section and year, with the registered capital
 * of each year (data/industry/<ABBR>.json, one file a province, 0.5.1): {years, partial, gaps, rows: [{s, reg, diss}],
 * cap: {reg, diss} in thousand baht or null}. Null for a key of another length or a file of another shape. */
export function areaIndustry(file, key) {
  if (!file || !Array.isArray(file.years) || !Array.isArray(file.sections) || !key || (key.length !== 4 && key.length !== 6)) return null;
  const n = file.years.length;
  const district = key.length === 4;
  const raw = (district ? file.d : file.s)?.[key] || [];
  const cap = (district ? file.dc : file.sc)?.[key] || null;
  return {years: file.years.slice(), partial: file.partial || '',
    gaps: (file.incomplete || []).map(g => ({month: g.month, event: g.event, rows: g.rowsNotCounted})),
    rows: raw.map(r => ({s: file.sections[r[0]], reg: r.slice(1, 1 + n), diss: r.slice(1 + n, 1 + 2 * n)})),
    cap: cap ? {reg: cap.slice(0, n), diss: cap.slice(n, 2 * n)} : null};
}

/** The last `k` values that end at the last finite value: {sum, prev (the `k` before them, null when short), end index}. */
export function lastWindow(arr, k) {
  let end = arr.length - 1;
  while (end >= 0 && !Number.isFinite(arr[end])) end--;
  if (end < 0) return {sum: null, prev: null, end: -1};
  const sumOf = (a, b) => { if (a < 0) return null; let t = 0; for (let i = a; i <= b; i++) { if (!Number.isFinite(arr[i])) return null; t += arr[i]; } return t; };
  return {sum: sumOf(end - k + 1, end), prev: sumOf(end - 2 * k + 1, end - k), end};
}

/** The loader: meta, bundles, search and number files, each fetched once. */
export function createListStore({fetchJSON, version = ''}) {
  const v = version ? `?v=${version}` : '';
  const once = new Map();
  const get = (path, check) => {
    if (!once.has(path)) once.set(path, fetchJSON(`${BASE}${path}${v}`, {timeout: 90000}).then(j => { if (!check(j)) throw new Error(`Invalid ${path}`); return j; })
      .catch(e => { once.delete(path); throw e; }));
    return once.get(path);
  };
  const store = {
    meta: null,
    async loadMeta() { store.meta = await get('meta.json', j => j && Array.isArray(j.bundles) && j.search?.manifest); return store.meta; },
    bundleIndex(district) { return store.meta?.districtBundle?.[district] ?? -1; },
    async bundle(i) {
      const m = await store.loadMeta();
      const id = m.bundles[i];
      if (!id) return null;
      return get(`a/${id}.json`, j => j && Array.isArray(j.rows) && Array.isArray(j.jp));
    },
    loaded(i) { const id = store.meta?.bundles?.[i]; return id ? once.get(`a/${id}.json`) : null; },
    async bundleFor(area) {
      const m = await store.loadMeta();
      const d = districtOfArea(area);
      const i = d ? m.districtBundle[d] : m.districtBundle[`P${String(Math.abs(area)).padStart(2, '0')}`];
      return i == null ? null : store.bundle(i);
    },
    /** Juristic persons whose name starts with the question (legal-form words aside), most establishments first. */
    async search(query, {limit = 10} = {}) {
      const m = await store.loadMeta();
      const digits = String(query || '').replace(/[\s-]/g, '');
      if (/^\d{13}$/.test(digits)) { const e = await store.byNumber(digits); return {hits: e ? [e] : []}; }
      const key = queryKey(query);
      if (key.length < 2) return {hits: [], short: true};
      const {files, short} = shardFiles(m.search.manifest, key);
      if (short) return {hits: [], short: true};
      const shards = await Promise.all(files.map(n => get(`s/${n}.json`, j => j && Array.isArray(j.e))));
      const hits = [];
      for (const s of shards) {
        s.keys ||= s.e.map(e => keyOf(e[0], e[1]));
        for (let i = 0; i < s.e.length; i++) if (s.keys[i].startsWith(key)) hits.push({e: s.e[i], exact: s.keys[i] === key});
      }
      hits.sort((a, b) => (b.exact - a.exact) || (b.e[4] - a.e[4]) || (a.e[0] < b.e[0] ? -1 : 1));
      return {hits: hits.slice(0, limit).map(h => entryOf(h.e)), total: hits.length};
    },
    /** A 13-digit number → its search entry (name, head-office area, establishments), or null. */
    async byNumber(id) {
      const m = await store.loadMeta();
      const file = m.ids.office[id.slice(1, 3)];
      if (file == null) return null;
      const g = await get(`i/${file}.json`, j => j && j.g);
      const bi = bundleOfNumber(g.g[id.slice(0, 7)], id);
      if (bi < 0) return null;
      const b = await store.bundle(bi);
      const jp = b?.jp.find(x => x[0] === id);
      if (!jp) return null;
      const key = keyOf(jp[1], jp[2]);
      const {files} = shardFiles(m.search.manifest, key);
      for (const n of files || []) {
        const s = await get(`s/${n}.json`, j => j && Array.isArray(j.e));
        const e = s.e.find(x => x[2] === id);
        if (e) return entryOf(e);
      }
      return null;
    },
  };
  return store;
}

/** A search entry as the page reads it. */
export function entryOf(e) {
  const [text, f, id, area, est, branches] = e;
  return {id, text, f, name: fullName(text, f), area: Math.abs(area), noHQ: area < 0, est, founded: foundedYear(id),
    branches: branches ? String(branches).split(' ').map(Number) : []};
}
