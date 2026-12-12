/** CityMETER · Company — the data model (pure): decode data/index.json, rank areas, search names. */

/** data/index.json → the in-memory index. Every count is a measured count of the snapshot; an area with no record is 0
 *  only because the list has none there (the list covers the whole country); unassigned rows are kept apart. */
export function decodeIndex(json) {
  const provinces = json.provinces.map(p => ({...p, kind: 'P'}));
  const provinceById = new Map(provinces.map(p => [p.id, p]));
  const provinceByCode = new Map(provinces.map(p => [p.code, p]));
  const d = json.districts;
  const districts = d.code.map((code, i) => ({kind: 'D', code, th: d.th[i], en: d.en[i] || '', p: d.p[i], est: d.est[i], hq: d.hq[i], br: d.br[i], nosub: d.nosub[i], areaSqm: d.areaSqm[i]}));
  const districtByCode = new Map(districts.map(x => [x.code, x]));
  const districtsByProvince = new Map();
  for (const x of districts) { if (!districtsByProvince.has(x.p)) districtsByProvince.set(x.p, []); districtsByProvince.get(x.p).push(x); }
  const units = json.units;
  const n = units.code.length;
  const byCode = new Map(units.code.map((c, i) => [c, i]));
  const unitsByProvince = new Map(), unitsByDistrict = new Map();
  for (let i = 0; i < n; i++) {
    const p = units.p[i], dc = units.d[i];
    if (!unitsByProvince.has(p)) unitsByProvince.set(p, []);
    unitsByProvince.get(p).push(i);
    if (!unitsByDistrict.has(dc)) unitsByDistrict.set(dc, []);
    unitsByDistrict.get(dc).push(i);
  }
  return {meta: json.meta, national: json.national, provinces, provinceById, provinceByCode, districts, districtByCode, districtsByProvince,
    units, n, byCode, unitsByProvince, unitsByDistrict};
}

/** The value of a measure on a province or district record, or on unit i. */
export const valueOf = (key, rec) => (Number.isFinite(rec?.[key]) ? rec[key] : 0);
export const unitValue = (index, key, i) => index.units[key]?.[i] ?? 0;

/** Rank (1 = most) of `value` among `values` (ties share the better rank). */
export function rankOf(values, value) {
  let r = 1;
  for (const v of values) if (v > value) r++;
  return r;
}

/** Mid-rank percentile (0–100) of `value` among `values`: the share below plus half the ties. */
export function levelOf(values, value) {
  if (!values.length) return null;
  let below = 0, same = 0;
  for (const v of values) { if (v < value) below++; else if (v === value) same++; }
  return Math.round(((below + same / 2) / values.length) * 100);
}

export const areaKm2 = sqm => (Number.isFinite(sqm) ? sqm / 1e6 : null);
export const areaRai = sqm => (Number.isFinite(sqm) ? sqm / 1600 : null);

const fold = s => String(s || '').toLowerCase().normalize('NFC').replace(/\s+/g, '').replace(/^(จังหวัด|อำเภอ|เขต|ตำบล|แขวง|อ\.|ต\.)/, '');
const strip = s => fold(s).replace(/^(บริษัท|ห้างหุ้นส่วนจำกัด|ห้างหุ้นส่วนสามัญนิติบุคคล)/, '').replace(/(จำกัด\(มหาชน\)|จำกัด)$/, '');

/** Search provinces, districts, subdistricts and (when loaded) juristic persons with ten or more establishments. */
export function search(index, query, {companies = null, limit = 12} = {}) {
  const q = fold(query);
  if (!q) return [];
  const hits = [];
  const score = (name, en = '') => {
    const a = fold(name), b = fold(en);
    if (a === q || b === q) return 0;
    if (a.startsWith(q) || b.startsWith(q)) return 1;
    if (a.includes(q) || b.includes(q)) return 2;
    return -1;
  };
  for (const p of index.provinces) { const s = score(p.th, p.en); if (s >= 0) hits.push({kind: 'P', id: p.id, s, w: 0}); }
  for (const d of index.districts) { const s = score(d.th, d.en); if (s >= 0) hits.push({kind: 'D', id: d.code, s, w: 1}); }
  const u = index.units;
  for (let i = 0; i < index.n; i++) {
    const s = /^\d{6}$/.test(q) ? (u.code[i] === q ? 0 : -1) : score(u.th[i], u.en[i]);
    if (s >= 0) hits.push({kind: 'S', id: i, s, w: 2});
  }
  if (companies && q.length >= 2) {
    const qq = strip(query);
    for (const c of companies) {
      let s = -1;
      if (/^\d{13}$/.test(q)) s = c.id === q ? 0 : -1;
      else if (qq) { const n = strip(c.n); s = n === qq ? 0 : n.startsWith(qq) ? 1 : n.includes(qq) ? 2 : -1; }
      if (s >= 0) hits.push({kind: 'C', id: c.id, s, w: 3, est: c.est});
    }
  }
  hits.sort((a, b) => a.s - b.s || a.w - b.w || (b.est || 0) - (a.est || 0));
  return hits.slice(0, limit);
}

/** Companies (data/companies.json) → Map id → record; the province list as an object for lookups. */
export function decodeCompanies(json) {
  const list = (json?.companies || []).map(c => ({...c, byProvince: new Map(c.p)}));
  return {meta: json?.meta || {}, list, byId: new Map(list.map(c => [c.id, c]))};
}
