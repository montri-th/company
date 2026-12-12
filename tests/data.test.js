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
  assert.equal(n.est, 1027302);
  assert.equal(n.hq + n.br, n.est);
  assert.equal(n.entities, 761276);
  assert.equal(n.hq, 761262);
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
  assert.equal(sum(s.vat.national.hq) + sum(s.vat.national.br), 1027301, 'all but the row without a province');
});

test('juristic persons with ten or more establishments: 1,860, provinces add up to their establishments', () => {
  const c = readJSON('data/companies.json').companies;
  assert.equal(c.length, 1860);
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
