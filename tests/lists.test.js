/** 0.4.8 · every establishment by area, the name search and founding years (data/lists, scripts/build/lists.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {readJSON, readText, ROOT, load} from './helpers.js';
import {lowerBoundLine} from '../js/panel.js';
import {norm, queryKey, keyOf, fullName, foundedYear, shardFiles, bundleOfNumber, rowsIn, rowOf, listView, areaSeries, entryOf, districtOfArea} from '../js/lists.js';

const meta = () => readJSON('data/lists/meta.json');
const bundle = id => readJSON(`data/lists/a/${id}.json`);
const shard = n => readJSON(`data/lists/s/${n}.json`);

test('rules: the search key, the legal-form words, the founding year in digits 5–7 of a DBD number', () => {
  assert.equal(queryKey('บริษัท ซีพี ออลล์ จำกัด (มหาชน)'), 'ซีพีออลล์');
  assert.equal(queryKey('หจก. ทดสอบ'), 'ทดสอบ');
  assert.equal(queryKey('  Empire  Tower '), 'empiretower');
  assert.equal(norm('เอ็ม. บี. เค.'), 'เอ็มบีเค');
  assert.equal(fullName('ซีพี ออลล์', 1), 'บริษัท ซีพี ออลล์ จำกัด (มหาชน)');
  assert.equal(fullName('ทองยิ่งเจริญ', 3), 'ห้างหุ้นส่วนสามัญนิติบุคคล ทองยิ่งเจริญ');
  assert.equal(fullName('บริษัท แปลก', 10), 'บริษัท แปลก');
  assert.equal(foundedYear('0105537086432'), 1994); // Counter Service, 2537
  assert.equal(foundedYear('0107542000011'), 1999); // CP ALL's public-company number, 2542
  assert.equal(foundedYear('0102494001802'), 1951);
  assert.equal(foundedYear('0993000009266'), null); // a Revenue Department number of a foreign company
  assert.equal(foundedYear('0267354800111'), null); // year outside 2400–2569 BE
  assert.equal(districtOfArea(100402), '1004');
  assert.equal(districtOfArea(1004), '1004');
  assert.equal(districtOfArea(10), '');
});

test('the lists add up to the release: rows, juristic persons, every district in a bundle, founding years', () => {
  const m = meta();
  const {indexJSON} = load();
  const N = indexJSON.national;
  assert.equal(m.counts.rows, N.est);
  assert.equal(m.counts.juristic, N.entities);
  assert.equal(m.gate.search, N.entities);
  assert.equal(m.gate.numbers, N.entities);
  for (const code of indexJSON.districts.code) assert.ok(m.districtBundle[code] != null, code);
  const f = m.founded.national;
  assert.equal(f.hq.reduce((s, v) => s + v, 0) + f.before + f.unknown, N.hq);
  for (const p of indexJSON.provinces) {
    const r = m.founded.byProvince[p.id];
    assert.ok(r, p.id);
    assert.equal(r.hq.reduce((s, v) => s + v, 0) + r.before + r.unknown, p.hq, p.id);
  }
  assert.equal(m.multi.length, 1860 + 8 + 56);
  assert.equal(m.release, indexJSON.meta.release);
});

test('an area’s rows equal its counts (Silom 100402, Bang Na district 1047 with its district-only rows)', () => {
  const m = meta();
  const {index} = load();
  const silom = index.byCode.get('100402');
  const b = bundle(m.bundles[m.districtBundle['1004']]);
  const ks = rowsIn(b, {unit: '100402'});
  const rows = ks.map(k => rowOf(b, k));
  assert.equal(rows.filter(r => r.br === 0).length, index.units.hq[silom]);
  assert.equal(rows.filter(r => r.br !== 0).length, index.units.br[silom]);
  const bn = bundle(m.bundles[m.districtBundle['1047']]);
  const d = index.districtByCode.get('1047');
  const dks = rowsIn(bn, {district: '1047'});
  assert.equal(dks.length, d.est);
  assert.equal(dks.filter(k => bn.rows[k][2] === 1047).length, d.nosub);
  const s = areaSeries(b, ks);
  assert.equal(s.hq.reduce((x, v) => x + v, 0) + s.br.reduce((x, v) => x + v, 0) + s.noVat, ks.length);
  assert.equal(s.founded.reduce((x, v) => x + v, 0) + s.before + s.unknown, index.units.hq[silom]);
});

test('0.4.9: the Khok Kwang row is listed in ต.โคกกว้าง 380803 of อ.บุ่งคล้า (owner 2026-12-13 10:56, move the record to Khok Kwang in Bung Khla now)', () => {
  const m = meta();
  const {index} = load();
  const b = bundle(m.bundles[m.districtBundle['3808']]);
  const ks = rowsIn(b, {unit: '380803'});
  const rows = ks.map(k => rowOf(b, k));
  const u = index.byCode.get('380803');
  assert.equal(rows.length, 11);
  assert.equal(rows.filter(r => r.br === 0).length, 9);
  assert.equal(rows.filter(r => r.br === 0).length, index.units.hq[u]);
  assert.ok(rows.some(r => r.id === '0433554000741' && r.br === 0), 'the moved head office is in its subdistrict');
  const d1 = index.districtByCode.get('3801');
  assert.equal(rowsIn(bundle(m.bundles[m.districtBundle['3801']]), {district: '3801'}).length, d1.est);
  assert.equal(d1.est, 681, '0.5.2: 663 + 5 bank establishments (company-r4) + 13 VAT registrants of company-r5 in อ.เมืองบึงกาฬ');
  assert.equal(d1.nosub, 0);
});

test('the search: every sampled entry routes to its own file, keys are in order, numbers find their bundle', () => {
  const m = meta();
  const manifest = m.search.manifest;
  let checked = 0;
  for (let n = 0; n < m.search.files; n++) {
    const s = shard(n);
    assert.equal(s.e.length, s.n);
    let prev = '';
    s.e.forEach((e, i) => {
      const key = keyOf(e[0], e[1]) || e[2];
      assert.ok(key >= prev, `order in file ${n} at ${i}`);
      prev = key;
      if (i % 97 === 0) {
        const r = shardFiles(manifest, key);
        assert.ok(r.files?.includes(n), `${e[2]} routes to ${JSON.stringify(r)} not ${n}`);
        checked++;
      }
    });
  }
  assert.ok(checked > 7000, String(checked));
  // numbers: CP ALL (head office in Bang Rak's Silom), and a sample from one search file
  const sample = shard(Math.floor(m.search.files / 2)).e.filter((_, i) => i % 400 === 0).concat([['ซีพี ออลล์', 1, '0107542000011', 100402, 1]]);
  for (const e of sample) {
    const id = e[2];
    const file = m.ids.office[id.slice(1, 3)];
    const g = readJSON(`data/lists/i/${file}.json`).g;
    const bi = bundleOfNumber(g[id.slice(0, 7)], id);
    assert.ok(bi >= 0, id);
    assert.ok(bundle(m.bundles[bi]).jp.some(x => x[0] === id), `${id} in ${m.bundles[bi]}`);
  }
  assert.equal(bundleOfNumber(readJSON(`data/lists/i/${m.ids.office['10']}.json`).g['0107542'], '0107542999999'), -1);
});

test('the search finds a name by its start, legal-form words aside, most establishments first', () => {
  const m = meta();
  const key = queryKey('บริษัท ซีพี ออลล์');
  const {files} = shardFiles(m.search.manifest, key);
  const hits = files.flatMap(n => shard(n).e).filter(e => keyOf(e[0], e[1]).startsWith(key)).map(entryOf).sort((a, b) => b.est - a.est);
  assert.equal(hits[0].id, '0107542000011');
  assert.equal(hits[0].name, 'บริษัท ซีพี ออลล์ จำกัด (มหาชน)');
  assert.ok(hits[0].est >= 10);
  assert.deepEqual(shardFiles(m.search.manifest, 'เ'), {short: true});
});

test('list view: tabs, filter by name, building or number, three orders', () => {
  const b = {jp: [['0105537086432', 'เคาน์เตอร์เซอร์วิส', 0], ['0105566000001', 'ใหม่ล่าสุด', 0], ['0103550000002', 'ก่อสร้างดี', 2]],
    rows: [[0, 0, 100402, 19950101], [0, 12, 100402, 20200101], [1, 0, 100402, 20230505], [2, 0, 100402, 20070101]], bn: ['อาคารทดสอบ'], b: {1: 0}, c: {3: 202411}};
  const ks = rowsIn(b, {unit: '100402'});
  let v = listView(b, ks, {tab: 'hq'});
  assert.deepEqual(v.counts, {hq: 3, br: 1, all: 4, closed: 1});
  assert.deepEqual(v.rows.map(r => r.text), ['ก่อสร้างดี', 'เคาน์เตอร์เซอร์วิส', 'ใหม่ล่าสุด']);
  v = listView(b, ks, {tab: 'all', sort: 'founded'});
  assert.equal(v.rows[0].text, 'ใหม่ล่าสุด');
  v = listView(b, ks, {tab: 'all', sort: 'vat'});
  assert.equal(v.rows[0].vat, 20230505);
  assert.equal(listView(b, ks, {tab: 'all', filter: 'บริษัท เคาน์เตอร์'}).rows.length, 2);
  assert.equal(listView(b, ks, {tab: 'all', filter: 'อาคารทดสอบ'}).rows.length, 1);
  assert.equal(listView(b, ks, {tab: 'all', filter: '05566'}).rows.length, 1);
  assert.equal(listView(b, ks, {tab: 'closed'}).rows[0].closed, 202411);
});

test('publication: the lists stay under Cloudflare’s file limits and carry no private link', () => {
  const dir = join(ROOT, 'data/lists');
  let files = 0;
  for (const sub of ['a', 's', 'i']) for (const f of readdirSync(join(dir, sub))) {
    files++;
    assert.ok(statSync(join(dir, sub, f)).size < 4 * 1024 ** 2, `${sub}/${f} under 4 MB`);
  }
  assert.ok(files <= 220, String(files));
  const t = readText('data/lists/meta.json');
  assert.doesNotMatch(t, /docs\.google\.com|drive\.google\.com|chatgpt\.com/);
});

test('the “at least” line names old khwaeng names only in Bang Na and Bang Bon; elsewhere no reason (0.5.3)', () => {
  const {index} = load();
  for (const code of ['1047', '1050']) assert.match(lowerBoundLine(index.districtByCode.get(code)), /ชื่อแขวงเดิมก่อนแบ่งใหม่/, code);
  const others = index.districts.filter(d => d.nosub > 0 && d.p !== 'BKK');
  assert.deepEqual(others.map(d => d.code).sort(), ['4016']);  // company-r6 placed the eight rows of seven districts
  for (const d of others) {
    const line = lowerBoundLine(d);
    assert.match(line, /ระบุได้แค่อำเภอ/, d.code);
    assert.doesNotMatch(line, /เดิมก่อนแบ่ง/, d.code);
  }
  assert.equal(lowerBoundLine(index.districtByCode.get('3801')), '');
});
