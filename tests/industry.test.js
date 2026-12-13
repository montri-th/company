/** 0.5.1 · DBD registrations and dissolutions by industry (TSIC section) and registered capital: data/industry, scripts/build/industry.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {readJSON, ROOT, load} from './helpers.js';
import {areaIndustry} from '../js/lists.js';
import {industryBlock, TSIC} from '../js/panel.js';
import {num} from '../js/format.js';

const meta = () => readJSON('data/industry/meta.json');
const files = () => readdirSync(join(ROOT, 'data/industry')).filter(f => f.endsWith('.json') && f !== 'meta.json').sort();
const file = id => readJSON(`data/industry/${id}.json`);
const SECTIONS = 'ABCDEFGHIJKLMNOPQRSTUX'.split('');

test('one file a province; the 526,670 events of 0.5.0 with their objective code and capital; 4-digit codes padded', () => {
  const m = meta();
  const {indexJSON} = load();
  assert.deepEqual(files(), indexJSON.provinces.map(p => `${p.id}.json`).sort());
  assert.deepEqual(m.years, [2022, 2023, 2024, 2025, 2026]);
  assert.equal(m.lastMonth, '2026-11');
  assert.deepEqual(m.yearsPartial, {2026: '2026-01 to 2026-11'});
  assert.equal(m.events.rows, 526670);
  assert.equal(m.events.parts.length, 5);
  assert.equal(m.paddedCodes, 5456);
  assert.deepEqual(m.unknownSection, {registration: 12, dissolution: 25});
  assert.deepEqual(m.capitalMissing, {});
  const bySec = s => m.bySection.registration[s] + m.bySection.dissolution[s];
  assert.equal(SECTIONS.reduce((t, s) => t + bySec(s), 0), 526670);
  // the 1,920 rows that kept their 0 plus the 5,456 that lost it, all in A and B
  assert.equal(bySec('A') + bySec('B'), 1920 + 5456);
  assert.deepEqual(m.notComparedAtDistrict, {dissolution: [2026]});
  for (const [id, bytes] of Object.entries(m.files)) assert.ok(bytes < 150000, `${id} ${bytes}`);
  assert.deepEqual(Object.keys(TSIC), SECTIONS);
});

test('codes sit in their province and district; rows are whole, never negative, never all zero; capital in thousand baht', () => {
  const {indexJSON} = load();
  const districts = new Set(indexJSON.districts.code), units = new Set(indexJSON.units.code);
  for (const f of files()) {
    const o = file(f.replace('.json', ''));
    const pc = indexJSON.provinces.find(p => p.id === o.p).code;
    assert.deepEqual(o.sections, SECTIONS, f);
    assert.equal(o.partial, '2026-11');
    for (const [level, set] of [['d', districts], ['s', units]]) {
      for (const [code, rows] of Object.entries(o[level])) {
        assert.ok(set.has(code) && code.startsWith(pc), `${f} ${code}`);
        const seen = new Set();
        for (const r of rows) {
          assert.equal(r.length, 11, `${code}`);
          assert.ok(Number.isInteger(r[0]) && r[0] >= 0 && r[0] < SECTIONS.length && !seen.has(r[0]), `${code} section`);
          seen.add(r[0]);
          r.slice(1).forEach(v => assert.ok(Number.isInteger(v) && v >= 0, `${code} count`));
          assert.ok(r.slice(1).some(v => v > 0), `${code} all zero`);
        }
        const cap = o[level === 'd' ? 'dc' : 'sc'][code];
        assert.equal(cap.length, 10, `${code} capital`);
        cap.forEach(v => assert.ok(Number.isInteger(v) && v >= 0, `${code} capital`));
      }
    }
  }
});

test('the sections add up to the registrations and dissolutions the events block shows (0.5.0)', () => {
  for (const f of files()) {
    const id = f.replace('.json', '');
    const o = file(id), ev = readJSON(`data/events/${id}.json`);
    const tally = rows => [0, 1].map(k => [0, 1, 2, 3, 4].map(j => rows.reduce((t, r) => t + r[1 + k * 5 + j], 0)));
    for (const [sc, arr] of Object.entries(ev.s)) assert.deepEqual(tally(o.s[sc] || []), arr, `${id} ${sc}`);
    for (const [dc, arr] of Object.entries(ev.d)) {
      const t = tally(o.d[dc] || []);
      [0, 1].forEach(k => ev.years.forEach((y, j) => {
        const months = arr[k].filter((v, i) => ev.months[i].startsWith(String(y)));
        if (months.some(v => v === null)) assert.ok(t[k][j] >= months.reduce((a, v) => a + (v || 0), 0), `${dc} ${k} ${y}`);
        else assert.equal(t[k][j], months.reduce((a, v) => a + v, 0), `${dc} ${k} ${y}`);
      }));
    }
  }
});

test('reader and block: a subdistrict, its year buttons, the table totals, the capital line, the partial year and the empty year', () => {
  const o = file('BKK');
  const sc = Object.keys(o.s).find(k => o.s[k].length >= 10);
  const ind = areaIndustry(o, sc);
  assert.equal(areaIndustry(o, '10'), null);
  assert.equal(ind.years.length, 5);
  assert.ok(ind.rows.every(r => r.reg.length === 5 && r.diss.length === 5 && TSIC[r.s]));
  const html = industryBlock(ind, {indYear: ''});
  assert.equal((html.match(/data-action="ind-year"/g) || []).length, 5);
  assert.match(html, /aria-pressed="true">2569\*</);
  const reg = ind.rows.reduce((t, r) => t + r.reg[4], 0), diss = ind.rows.reduce((t, r) => t + r.diss[4], 0);
  assert.ok(html.includes(`<tfoot><tr><th scope="row">รวม</th><td class="num data-number">${num(reg)}</td><td class="num data-number">${num(diss)}</td></tr></tfoot>`));
  assert.match(html, /ล้านบาท ทุนจดทะเบียนรวมของรายที่จดตั้งใหม่ปี 2569\*/);
  assert.match(html, /\* ปี 2569 นับถึง/);
  assert.ok((html.match(/<tr>/g) || []).length <= 1 + 8 + 2);
  const y2022 = industryBlock(ind, {indYear: '2022'});
  assert.match(y2022, /aria-pressed="true">2565</);
  assert.doesNotMatch(y2022, /\* ปี 2569/);
  const empty = industryBlock({...ind, rows: []}, {});
  assert.match(empty, /ไม่มีการจดตั้งหรือจดเลิกในพื้นที่นี้/);
  assert.match(industryBlock({failed: true}), /โหลดประเภทธุรกิจไม่สำเร็จ/);
  assert.equal(industryBlock(null), '');
});
