/** Data gates of release company-r1: the files the page reads are whole, consistent and say what they cover. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {readJSON, readText, ROOT} from './helpers.js';

const index = readJSON('data/index.json');
const sum = a => a.reduce((s, v) => s + v, 0);

test('77 provinces, 928 districts, 7,436 subdistricts; national totals of the VAT list', () => {
  assert.equal(index.provinces.length, 77);
  assert.equal(index.districts.code.length, 928);
  assert.equal(index.units.code.length, 7436);
  const n = index.national;
  // 0.5.2: company-r4 adds the 3,069 establishments of the 9 Thai public banks that company-r1's name rule left out,
  // company-r5 the 16,769 VAT registrants outside the four DBD forms that are not natural persons
  assert.equal(n.est, 1027302 + 3069 + 16769);
  assert.equal(n.hq + n.br, n.est);
  assert.equal(n.entities, 761276 + 9 + 12030);
  assert.equal(n.hq, 761262 + 9 + 12030);
  assert.equal(n.forms[1], 1448 + 9 + 2, 'public limited companies: the 9 banks and 2 of company-r5');
  assert.equal(n.hq - n.forms.reduce((t, v) => t + v, 0), 11904, 'head offices outside the four DBD forms (company-r5), shown apart');
});

test('areas add up: provinces, districts and subdistricts against the national total and the unassigned rows', () => {
  const n = index.national, u = n.unassigned;
  assert.equal(sum(index.provinces.map(p => p.est)) + u.province, n.est);
  assert.equal(sum(index.districts.est) + u.district, n.est);
  assert.equal(sum(index.units.est) + u.subdistrict, n.est, "rows without a subdistrict include the rows without a district");
  for (const p of index.provinces) assert.equal(p.hq + p.br, p.est, p.id);
  for (let i = 0; i < index.units.code.length; i++) assert.equal(index.units.hq[i] + index.units.br[i], index.units.est[i]);
});

test('every province has its frame with exactly its subdistricts, and the hash the index names', () => {
  const byProv = new Map();
  index.units.p.forEach((p, i) => { if (!byProv.has(p)) byProv.set(p, []); byProv.get(p).push(i); });
  const files = readdirSync(join(ROOT, 'data/frames')).filter(f => f.endsWith('.json'));
  assert.equal(files.length, 77);
  for (const f of files) {
    const id = f.replace('.json', '');
    const bytes = readFileSync(join(ROOT, 'data/frames', f));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), index.meta.frames[id], f);
    const frame = JSON.parse(bytes);
    assert.deepEqual(frame.units.features.map(x => x.id).sort((a, b) => a - b), byProv.get(id), f);
  }
});

test('time series: 83 national months with no gap; provinces from Jan 2020; nulls never stand for zero', () => {
  const s = readJSON('data/series.json');
  assert.equal(s.dbd.months.length, 83);
  assert.equal(s.dbd.months[0], '2020-01');
  assert.ok(s.dbd.national.new.every(Number.isFinite) && s.dbd.national.closed.every(Number.isFinite));
  const bkk = s.dbd.byProvince.BKK;
  const first = bkk.new.findIndex(Number.isFinite);
  assert.equal(s.dbd.months[first], '2020-01');
  assert.ok(bkk.new.slice(0, first).every(v => v === null));
  assert.equal(sum(s.vat.national.hq) + sum(s.vat.national.br), 1027301 + 3069 + 16769 - 114, 'all but the rows without a VAT date (0.5.2: company-r4 and r5 recounted in; 114 of r5 have no date)');
});

test('juristic persons with ten or more establishments: 1,924 (0.5.2: 8 banks and 56 others join), provinces add up to their establishments', () => {
  const c = readJSON('data/companies.json').companies;
  assert.equal(c.length, 1860 + 8 + 56);
  for (const x of c) {
    assert.ok(x.est >= 10, x.id);
    assert.ok(/^\d{13}$/.test(x.id), x.id);
    assert.equal(sum(x.p.map(([, n]) => n)), x.est, x.id);
  }
});

test('publication hygiene: no private sheet or Drive link and no credential in the published files', () => {
  const files = ['index.html', 'README.md', 'AGENTS.md', 'DATA_METHOD.md', 'PRODUCT_STATEMENT.md', 'llms.txt',
    'data/index.json', 'data/series.json', 'data/companies.json', ...readdirSync(join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => `js/${f}`)];
  for (const f of files) {
    const t = readText(f);
    assert.doesNotMatch(t, /docs\.google\.com|drive\.google\.com|chatgpt\.com\/(share|c|g)\//, f);
    assert.doesNotMatch(t, /(api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{16,}/i, f);
  }
});

test('buildings and places (0.4.0): both link rounds whole — counts, points, sites, outlines, pages and no link left out silently', () => {
  const B = readJSON('data/buildings.json');
  const {meta, names, buildings} = B;
  assert.deepEqual(Object.fromEntries(Object.entries(meta.links.tabs).map(([k, v]) => [k, v.tab])), {'company-r1': '37_BUILDING_LINKS', 'company-r2': '40_BUILDING_LINKS_R2'});
  assert.equal(meta.links.tabs['company-r1'].rows, 7679);
  assert.equal(meta.links.tabs['company-r2'].rows, 4157);
  assert.equal(meta.links.rows, 7679 + 4157);
  assert.equal(meta.links.venues, 195 + 170);
  const shown = sum(buildings.map(b => b.links.length));
  assert.equal(shown, meta.links.rowsShown);
  assert.equal(shown + sum(meta.links.unresolved.map(u => u.rows)), meta.links.rows);
  for (const u of meta.links.unresolved) assert.ok(u.why && u.dataset && u.rows > 0, `${u.id} says why`);
  const KINDS = {shopping: 'shoppingcenter', office: 'office', hospital: 'hospital', hotel: 'hotel', estate: 'industrialestate', factory: 'factory', campus: 'university', school: 'school', government: 'governmentoffice'};
  const inThailand = ([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat) && lat > 5 && lat < 21 && lon > 97 && lon < 106;
  const ids = new Set();
  for (const b of buildings) {
    assert.ok(!ids.has(b.id), `unique ${b.id}`); ids.add(b.id);
    assert.ok(b.kind in KINDS, `${b.id} kind ${b.kind}`);
    assert.equal(b.est, b.links.length, `${b.id} establishments = its links`);
    assert.equal(b.hq + b.br, b.est);
    assert.equal(b.hq, b.links.filter(l => l[1] === '00000').length);
    assert.equal(b.ent, new Set(b.links.map(l => l[0])).size);
    assert.equal(sum(b.venues.map(v => v.n)) >= b.est, true, `${b.id} venues cover the building`);
    for (const [t, br, k] of b.links) { assert.ok(/^\d{13}$/.test(t) && /^\d{5}$/.test(br)); assert.ok(names[k], `${b.id} name of ${t}`); }
    assert.ok(inThailand([b.lon, b.lat]), `${b.id} point in Thailand`);
    assert.ok(/^\d{6}$/.test(b.s), `${b.id} subdistrict code`);
    // 0.4.0: the page draws no shape of its own (the family massing does); the file keeps points, sites and outlines.
    for (const gone of ['fp', 'h', 'basis']) assert.equal(b[gone], undefined, `${b.id} carries no ${gone}`);
    if (b.site) { assert.ok(b.site.pts.length >= 1 && b.site.pts.every(inThailand), `${b.id} site points`); assert.equal(b.site.n, b.site.pts.length); }
    if (b.area) { assert.ok(['estate', 'campus'].includes(b.kind), `${b.id} an outline is an estate's or a campus's`); assert.ok(b.area.ring.length >= 4 && b.area.ring.every(inThailand)); assert.deepEqual(b.area.ring[0], b.area.ring[b.area.ring.length - 1]); }
    if (b.points) assert.equal(b.points.length, b.venues.length, `${b.id} one point per venue`);
    for (const v of b.venues) {
      assert.ok(!/[฀-๿]/.test(v.nameEn), `${v.id} English name carries no Thai`);
      assert.equal(v.demo, KINDS[v.kind], `${v.id} opens in its own demo`);
      assert.ok(/^[a-z]+$/.test(v.item) && v.key, `${v.id} address e=${v.item}:${v.key}`);
    }
  }
  assert.equal(meta.shapes.withSite, buildings.filter(b => b.site).length);
  assert.equal(meta.shapes.withArea, buildings.filter(b => b.area).length);
  for (const ds of ['research.TH.shopping', 'research.TH.office', 'research.TH.hospital', 'research.TH.hotel', 'research.TH.industrial_estates', 'research.TH.factory', 'research.TH.university', 'research.TH.school', 'research.TH.government_office'])
    assert.ok(/^[0-9a-f]{40}$/.test(meta.venueSources[ds].commit), `${ds} pinned to a commit`);
});

test('building units (0.4.0): the family\'s CityMETER unit files, one per province with units, indexed', () => {
  const index = readJSON('data/building-units/index.json');
  assert.ok(Array.isArray(index.provinces) && index.provinces.length > 0);
  for (const p of index.provinces.filter(x => x.cm > 0)) {
    const f = readJSON(`data/building-units/${p.province}.json`);
    assert.equal(f.province, p.province);
    assert.ok(Array.isArray(f.units));
  }
});
