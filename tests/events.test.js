/** 0.5.0 · DBD registrations and dissolutions by district (monthly) and subdistrict (yearly): data/events, scripts/build/events.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {readJSON, readText, ROOT, load} from './helpers.js';
import {areaEvents, lastWindow} from '../js/lists.js';
import {birthsDeaths, birthsDeathsYears, stackedYears} from '../js/charts.js';
import {eventsBlock} from '../js/panel.js';

const meta = () => readJSON('data/events/meta.json');
const files = () => readdirSync(join(ROOT, 'data/events')).filter(f => f.endsWith('.json') && f !== 'meta.json').sort();
const file = id => readJSON(`data/events/${id}.json`);
const sum = a => a.reduce((t, v) => t + (Number.isFinite(v) ? v : 0), 0);

test('one file a province; months Jan 2022 – Nov 2026 with no gap; the events recounted equal both tables', () => {
  const m = meta();
  const {indexJSON} = load();
  assert.deepEqual(files(), indexJSON.provinces.map(p => `${p.id}.json`).sort());
  assert.equal(m.months.length, 59);
  assert.equal(m.months[0], '2022-01');
  assert.equal(m.lastMonth, '2026-11');
  assert.deepEqual(m.years, [2022, 2023, 2024, 2025, 2026]);
  assert.deepEqual(m.yearsPartial, {2026: '2026-01 to 2026-11'});
  assert.equal(m.recount.rows, 526670);
  assert.equal(m.recount.parts.length, 4);
  assert.deepEqual(m.incomplete, [{month: '2026-11', event: 'dissolution', rowsNotCounted: 549}]);
  assert.equal(m.noProvince.registration, 36);
  assert.equal(m.noProvince.dissolution, 0);
  // the totals leave out the month that could not be counted (2,383 countable dissolutions of Nov 2026 are not added)
  assert.deepEqual(m.totals, {registration: 416361, dissolution: 107890});
  for (const [id, bytes] of Object.entries(m.files)) assert.ok(bytes < 40000, `${id} ${bytes}`);
});

test('every code sits in its province and district; counts are whole and never negative; a gap only where the QA tab says', () => {
  const {indexJSON} = load();
  const districts = new Set(indexJSON.districts.code), units = new Set(indexJSON.units.code);
  let reg = 0, dis = 0;
  for (const f of files()) {
    const o = file(f.replace('.json', ''));
    const pc = indexJSON.provinces.find(p => p.id === o.p).code;
    assert.equal(o.months.length, 59, f);
    for (const [dc, [up, down]] of Object.entries(o.d)) {
      assert.ok(districts.has(dc) && dc.startsWith(pc), `${f} ${dc}`);
      assert.equal(up.length, 59); assert.equal(down.length, 59);
      up.forEach(v => assert.ok(Number.isInteger(v) && v >= 0, `${dc} up`));
      down.forEach((v, i) => assert.ok(i === 58 ? v === null : Number.isInteger(v) && v >= 0, `${dc} down ${i}`));
      reg += sum(up); dis += sum(down);
    }
    if (o.po) { reg += sum(o.po[0]); dis += sum(o.po[1]); }
    for (const [sc, [up, down]] of Object.entries(o.s)) {
      assert.ok(units.has(sc) && sc.startsWith(pc), `${f} ${sc}`);
      assert.equal(up.length, 5); assert.equal(down.length, 5);
      [...up, ...down].forEach(v => assert.ok(Number.isInteger(v) && v >= 0, sc));
    }
    // a district's events not matched to a subdistrict: never negative
    for (const [dc, rows] of Object.entries(o.dn || {})) rows.flat().forEach(v => assert.ok(Number.isInteger(v) && v >= 0, `${dc} dn`));
  }
  assert.equal(reg, meta().totals.registration);
  assert.equal(dis, meta().totals.dissolution);
});

test('the province series from 2022 equals the district table: the five provinces tab 32 left at zero are filled', () => {
  const s = readJSON('data/series.json').dbd;
  const at = Object.fromEntries(s.months.map((m, i) => [m, i]));
  for (const id of ['LPN', 'LPG', 'KPT', 'NBP', 'ACR']) {
    const rec = s.byProvince[id];
    assert.ok(sum(rec.new.slice(at['2022-01'])) > 500, id);
  }
  for (const f of files()) {
    const o = file(f.replace('.json', ''));
    const rec = s.byProvince[o.p];
    o.months.forEach((mm, i) => {
      for (const [k, key] of [[0, 'new'], [1, 'closed']]) {
        const here = Object.values(o.d).reduce((t, arr) => t + (arr[k][i] ?? 0), 0) + (o.po ? (o.po[k][i] ?? 0) : 0);
        const ref = rec[key][at[mm]];
        if (mm === '2026-11' && key === 'closed') assert.equal(ref, null, `${o.p} gap`);
        else assert.equal(ref, here, `${o.p} ${mm} ${key}`);
      }
    });
  }
  // the unknown-province row keeps only the 36 registrations that name no province
  assert.equal(sum(s.unknownProvince.new.slice(at['2022-01'])), 36);
  assert.equal(sum(s.unknownProvince.closed.slice(at['2022-01'])), 0);
  assert.deepEqual(s.gaps, [{month: '2026-11', key: 'closed', rows: 549}]);
  // the national total keeps DBD's own figure, the gap month included
  assert.equal(s.national.closed[at['2026-11']], 2932);
  assert.match(readJSON('data/series.json').meta.dbdProvinceFix, /LPN 1,632\/604/);
});

test('areaEvents: a district by month with the gap, a subdistrict by year with the partial year, the unmatched counts', () => {
  const lpn = file('LPN');
  const d = areaEvents(lpn, '5101');
  assert.equal(d.kind, 'month');
  assert.equal(d.labels.length, 59);
  assert.equal(d.down[58], null);
  assert.ok(Number.isInteger(d.up[58]));
  assert.deepEqual(d.gaps, [{month: '2026-11', event: 'dissolution', rows: 549}]);
  const s = areaEvents(lpn, '510101');
  assert.equal(s.kind, 'year');
  assert.deepEqual(s.labels, [2022, 2023, 2024, 2025, 2026]);
  assert.equal(s.partial, '2026-11');
  assert.deepEqual([s.up, s.down], lpn.s['510101']);
  // Bang Na: old khwaeng names in the files leave events at the district only
  const bn = areaEvents(file('BKK'), '104702');
  assert.equal(bn.notMatched.level, 'subdistrict');
  assert.ok(bn.notMatched.registration + bn.notMatched.dissolution > 100);
  // an area with no event in the files is counted zero, the gap month still a gap
  const none = areaEvents({months: lpn.months, years: lpn.years, incomplete: lpn.incomplete, d: {}, s: {}}, '5199');
  assert.equal(sum(none.up), 0);
  assert.equal(none.down[58], null);
  assert.equal(areaEvents(lpn, '51'), null);
});

test('lastWindow: the window ends at the last counted value and never adds a gap as zero', () => {
  const arr = [1, 1, 1, 1, 2, 2, 2, 2, null];
  assert.deepEqual(lastWindow(arr, 4), {sum: 8, prev: 4, end: 7});
  assert.deepEqual(lastWindow([1, null, 1, 1], 3), {sum: null, prev: null, end: 3});
  assert.deepEqual(lastWindow([null, null], 12), {sum: null, prev: null, end: -1});
  assert.equal(lastWindow([1, 2, 3], 2).prev, null);
});

test('the panel block and the yearly chart: values, the partial year, the gap note, Thai and no stray values', () => {
  const svg = birthsDeathsYears({years: [2022, 2023, 2024, 2025, 2026], up: [22, 24, 18, 16, 24], down: [10, 11, 8, 13, 8], upLabel: 'จดตั้งใหม่', downLabel: 'จดเลิก', partial: 'ม.ค.–พ.ย. 2569'});
  assert.doesNotMatch(svg, /NaN|undefined/);
  assert.match(svg, /<span>2569\*<\/span>/, 'the partial year is marked under its column');
  // 0.5.5: the values are read in the columns' tips on the shared axis; no text is drawn inside the scaled picture
  const tips = [...svg.matchAll(/data-tip="([^"]*)"/g)].map(m => m[1].split('\n'));
  assert.equal(tips.length, 5, 'a column per year');
  assert.deepEqual(tips.at(-1), ['2569 (ม.ค.–พ.ย. 2569)', 'จดตั้งใหม่ 24', 'จดเลิก 8'], 'the partial year says so in its tip');
  assert.equal(tips.flat().filter(t => /^(จดตั้งใหม่|จดเลิก) \d+$/.test(t)).length, 10, 'every value is read in a tip');
  assert.doesNotMatch(svg, /<text/);
  const lpn = file('LPN');
  const month = eventsBlock(areaEvents(lpn, '5101'), '5101');
  assert.doesNotMatch(month, /NaN|undefined|null/);
  assert.match(month, /12 เดือนถึง ต\.ค\. 2569/);
  assert.match(month, /549 รายการทั่วประเทศอ่านเลขทะเบียนไม่ได้ จึงเว้นว่าง/);
  assert.match(month, /ไม่เฉพาะที่จด VAT/);
  const year = eventsBlock(areaEvents(file('BKK'), '104702'), '104702');
  assert.match(year, /เขตนี้มี [\d,]+ รายการที่ระบุแขวงไม่ได้/);
  assert.match(year, /ปี 2569 นับถึง พ\.ย\. 2569/);
  assert.equal(eventsBlock({failed: true}, '5101').includes('โหลดข้อมูลจดตั้งและจดเลิกไม่สำเร็จ'), true);
  assert.equal(eventsBlock(null, '5101'), '');
});

test('the page loads a province file beside the list and reports a failed file without blocking the list', () => {
  const app = readText('js/app.js');
  assert.match(app, /fetchJSON\(`data\/events\/\$\{p\.id\}\.json\$\{V\}`/);
  assert.match(app, /'data\/events': \['จดตั้งและจดเลิกรายพื้นที่'/);
  assert.match(app, /return \{failed: true\}/);
});

test('the column charts (0.5.5): the shared axis on round values, a tip per period, a month without a file named and never 0', () => {
  const html = birthsDeaths({months: ['2026-08', '2026-09', '2026-10'], up: [120, null, 90], down: [30, null, null],
    upLabel: 'จดทะเบียนใหม่', downLabel: 'จดทะเบียนเลิก', gapLabel: 'นับไม่ครบ จึงเว้นว่าง'});
  const labels = [...html.matchAll(/<span class="trend-tick"><span>([^<]*)<\/span><\/span>/g)].map(m => m[1]);
  assert.deepEqual(labels, ['200', '100', '0', '−100'], 'round values; dissolutions below 0');
  assert.equal((html.match(/<g class="trend-grid">[\s\S]*?<\/g>/)[0].match(/<line /g) || []).length, 3, 'a hairline per value but 0, which is the axis');
  const tips = [...html.matchAll(/data-tip="([^"]*)"/g)].map(m => m[1].split('\n'));
  assert.deepEqual(tips, [['ส.ค. 2569', 'จดทะเบียนใหม่ 120', 'จดทะเบียนเลิก 30'], ['ก.ย. 2569', 'ไม่มีไฟล์ของเดือนนี้'],
    ['ต.ค. 2569', 'จดทะเบียนใหม่ 90', 'จดทะเบียนเลิก: นับไม่ครบ จึงเว้นว่าง']]);
  assert.equal((html.match(/class="ts-gap"/g) || []).length, 2, 'the month without a file and the dissolutions left blank are marked, not drawn as 0');
  assert.match(html, /<div class="trend-plot" data-tips tabindex="0" role="group" aria-label="[^"]+">/);
  assert.match(html, /<div class="trend-tip" role="status" aria-live="polite">/);
  assert.match(html, /<div class="trend-x" aria-hidden="true"><span>ส\.ค\. 2569<\/span><span>ต\.ค\. 2569<\/span><\/div>/);
  assert.doesNotMatch(html, /<text|<title>|NaN|undefined/);
  const stack = stackedYears({years: [2020, 2021, 2022], a: [5, 0, 7], b: [2, 1, 0], aLabel: 'สำนักงานใหญ่', bLabel: 'สาขา'});
  assert.deepEqual([...stack.matchAll(/data-tip="([^"]*)"/g)].map(m => m[1].split('\n')), [['2563', 'สำนักงานใหญ่ 5', 'สาขา 2'], ['2564', 'สำนักงานใหญ่ 0', 'สาขา 1'], ['2565', 'สำนักงานใหญ่ 7', 'สาขา 0']]);
  assert.deepEqual([...stack.matchAll(/<span class="trend-tick"><span>([^<]*)<\/span>/g)].map(m => m[1]), ['10', '5', '0'], 'whole round steps from 0');
});
