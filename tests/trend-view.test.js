/**
 * 0.6.0 · where registrations rise and fall: the trend file and the district readings are what the builder writes, a
 * district is read exactly as its province is, the map's classes follow the shared reading plus this page's rule for a
 * small base, and the screen carries the two families of measures and the tray under the map.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {readText, readJSON, ROOT} from './helpers.js';
import {TREND_SCHEMA, direction, readings, isMeasured, seriesOf} from '../js/shell/trend.js';
import {TREND_FILE, TREND_ID, READINGS_FILE, READINGS_SCHEMA, PARTS, PCT_MIN_BASE, validTrend, eventsTrendDoc, readingOf, readingOver,
  changePct, classOf, groupsOf, readingsFile, decodeReadings, trendAt} from '../js/trend-data.js';
import {partReadings, smallBase, trendBlock, chipFor, hasTrend, lastLine, trendPeriod} from '../js/trend-view.js';
import {MEASURES, FAMILIES, DEFAULT_MEASURE, FAMILY_DEFAULT, STOCK_MEASURE, measureOf, familyOf, isTrend} from '../js/measures.js';
import {contextActions, actionBar} from '../js/ask.js';

const trend = () => readJSON(TREND_FILE);
const eventFiles = () => readdirSync(join(ROOT, 'data/events')).filter(f => f.endsWith('.json') && f !== 'meta.json').sort();
const provinceDocs = () => eventFiles().map(f => eventsTrendDoc(readJSON(`data/events/${f}`), trend()));

test('0.6.0: both trend files are what scripts/build/trend.mjs writes from the data of the repository, byte for byte', () => {
  const run = spawnSync(process.execPath, ['scripts/build/trend.mjs', '--check'], {cwd: ROOT, encoding: 'utf8'});
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
});

test('0.6.0: the trend file is the family contract — one flow of two parts, read monthly, the country and its 77 provinces', () => {
  const doc = trend();
  assert.equal(doc.schema, TREND_SCHEMA);
  assert.ok(validTrend(doc));
  assert.equal(doc.measure.id, TREND_ID);
  assert.deepEqual(doc.measure.parts.map(p => p.id), PARTS.map(p => p.id));
  assert.deepEqual([doc.direction.rule, doc.direction.flatPct, doc.direction.minMeasured], ['monthly-12v12', 2, 22]);
  const provinces = readJSON('data/index.json').provinces.map(p => p.id).sort();
  assert.equal(provinces.length, 77);
  assert.deepEqual(Object.keys(doc.areas).sort(), ['TH', ...provinces].sort());
  for (const p of provinces) assert.equal(doc.parents[p], 'TH');
  // EVID-05: a month that could not be fully counted carries no value, and no measured month is without one
  let blank = 0;
  for (const [at, rows] of Object.entries(doc.areas)) {
    for (const [period, value, state] of rows) {
      if (isMeasured(state)) assert.ok(Number.isFinite(value) && value >= 0, `${at} ${period}`);
      else { assert.equal(value, null, `${at} ${period}`); blank++; }
      if (state === 'measured_zero') assert.equal(value, 0);
    }
  }
  assert.ok(blank > 0, 'the month the dissolutions could not be counted is blank in every province');
  assert.match(doc.measure.th + (doc.notes || []).join(' ') + JSON.stringify(doc.segments), /ไม่เฉพาะที่จด VAT|ทุกราย/);
});

test('0.6.0: the country reads 86,952 registrations against 84,441 (+3.0%, up); 55 provinces up, 9 flat, 13 down', () => {
  const doc = trend();
  const th = readingOf(doc, 'TH');
  assert.deepEqual([th.new.latest, th.new.base, th.new.state], [86952, 84441, 'up']);
  assert.deepEqual(th.new.span, {base: ['2024-12', '2025-11'], latest: ['2025-12', '2026-11']});
  assert.deepEqual([th.dissolved.latest, th.dissolved.base, th.dissolved.state], [25212, 22736, 'up']);
  const provinces = Object.keys(doc.areas).filter(a => a !== 'TH');
  const g = groupsOf(provinces.map(p => [p, readingOf(doc, p).new]));
  assert.deepEqual([g.up.length, g.flat.length, g.down.length, g.small.length, g.insufficient.length], [55, 9, 13, 0, 0]);
  // a province's dissolutions stop a month before the country's: beside it the country is read over the province's months
  const msn = readingOf(doc, 'MSN').dissolved;
  assert.deepEqual(msn.span.latest, ['2025-11', '2026-10']);
  const beside = readingOver(doc, 'TH', 'dissolved', msn.span);
  assert.deepEqual(beside.span, msn.span);
  assert.notEqual(beside.latest, th.dissolved.latest);
});

test('0.6.0: a district is read as its province is — the province of the months file is the province of the trend file from 2022', () => {
  const doc = trend();
  let districts = 0;
  for (const d of provinceDocs()) {
    assert.ok(validTrend(d));
    const abbr = Object.keys(d.areas).find(a => !a.includes('/'));
    for (const part of PARTS) {
      const own = new Map(seriesOf(doc, abbr, part.id).map(p => [p.period, p]));
      for (const p of seriesOf(d, abbr, part.id)) {
        const q = own.get(p.period);
        assert.deepEqual([p.value, p.state], [q.value, q.state], `${abbr} ${part.id} ${p.period}`);
      }
      assert.deepEqual(readingOf(d, abbr)[part.id], readingOf(doc, abbr)[part.id], `${abbr} ${part.id}`);
    }
    for (const at of Object.keys(d.areas)) if (at.includes('/D/')) { districts++; assert.equal(d.parents[at], abbr); }
  }
  assert.equal(districts, 928);
  assert.equal(trendAt({province: 'KKN', district: '4001'}), 'KKN/D/4001');
  assert.equal(trendAt({province: 'KKN'}), 'KKN');
  assert.equal(trendAt(), 'TH');
});

test('0.6.0: the district readings file is the recount of every district, and decodes to the reading the page draws', () => {
  const json = readJSON(READINGS_FILE);
  assert.equal(json.schema, READINGS_SCHEMA);
  const docs = provinceDocs();
  const again = readingsFile(docs, {built: json.built, release: json.release});
  assert.deepEqual(again, json);
  const file = decodeReadings(json);
  assert.equal(file.by.size, 928);
  const known = new Set(readJSON('data/index.json').districts.code);
  for (const code of file.by.keys()) assert.ok(known.has(code), code);
  for (const d of docs) {
    for (const at of Object.keys(d.areas)) {
      if (!at.includes('/D/')) continue;
      const live = readingOf(d, at), kept = file.by.get(at.split('/D/')[1]);
      for (const p of PARTS) {
        assert.deepEqual([kept[p.id].state, kept[p.id].latest, kept[p.id].base, kept[p.id].delta, kept[p.id].span],
          [live[p.id].state, live[p.id].latest, live[p.id].base, live[p.id].delta, live[p.id].span], `${at} ${p.id}`);
        assert.equal(changePct(kept[p.id]), changePct(live[p.id]), `${at} ${p.id}`);
      }
    }
  }
  const g = groupsOf([...file.by].map(([code, r]) => [code, r.new]));
  assert.deepEqual([g.up.length, g.flat.length, g.down.length, g.small.length, g.insufficient.length], [231, 30, 147, 520, 0]);
  const of = code => { const r = file.by.get(code).new; return [r.base, r.latest]; };
  assert.deepEqual(of('4001'), [880, 1278], 'เมืองขอนแก่น');
  assert.deepEqual(of('2004'), [4024, 2782], 'บางละมุง');
  assert.equal(decodeReadings({schema: 'other'}), null);
});

test(`0.6.0: under ${PCT_MIN_BASE} in the 12 months before, an area carries no percentage, no colour and no rank — only its counts`, () => {
  const r = (base, latest, state = latest > base ? 'up' : latest < base ? 'down' : 'flat') => ({state, base, latest, delta: latest - base, pct: base > 0 && latest > 0 ? (latest - base) / base * 100 : null});
  assert.equal(changePct(r(19, 35)), null);
  assert.equal(classOf(r(19, 35)), 'small');
  assert.equal(changePct(r(0, 4)), null);
  assert.equal(classOf(r(0, 4)), 'small');
  assert.equal(Math.round(changePct(r(20, 30))), 50);
  assert.equal(classOf(r(20, 30)), 'up');
  assert.equal(classOf(r(100, 101, 'flat')), 'flat');
  assert.equal(classOf({state: 'insufficient'}), 'insufficient');
  assert.equal(changePct({state: 'insufficient'}), null);
  assert.equal(changePct(null), null);
});

test('0.6.0: the panel writes what the shared module writes; with a small base the sentence and the badge give the count, not a percentage', () => {
  const doc = trend(), nameOf = a => a;
  let same = 0;
  for (const at of Object.keys(doc.areas)) {
    for (const lang of ['th', 'en']) {
      const mine = partReadings(doc, at, {chip: '5y', lang, nameOf});
      if (mine.small) continue;
      const shared = readings(doc, at, {chip: '5y', lang, nameOf});
      assert.equal(mine.summary, shared.summary, `${at} ${lang}`);
      assert.equal(mine.badge, shared.badge, `${at} ${lang}`);
      same++;
    }
  }
  assert.ok(same >= 150);
  // แม่ฮ่องสอน: 19 dissolutions in the 12 months before → 35
  const d = direction(doc, 'MSN', {part: 'dissolved'});
  assert.deepEqual([d.base.value, d.latest.value], [19, 35]);
  assert.ok(smallBase(d));
  assert.ok(!smallBase(direction(doc, 'MSN', {part: 'new'})));
  const th = partReadings(doc, 'MSN', {chip: '5y', lang: 'th', nameOf}), en = partReadings(doc, 'MSN', {chip: '5y', lang: 'en', nameOf});
  const part = (html, id) => html.split(`data-part="${id}"`)[1].split('data-part="')[0];
  assert.ok(th.small && en.small);
  assert.match(part(th.summary, 'dissolved'), /35 ราย จาก 19 ใน 12 เดือนก่อน \(\+16 ราย · ฐานต่ำกว่า 20 ราย จึงไม่คิดเป็นร้อยละ\)/);
  assert.doesNotMatch(part(th.summary, 'dissolved'), /84\.2/);
  assert.match(part(en.summary, 'dissolved'), /\(\+16 juristic persons · fewer than 20 before, so no percentage\)/);
  assert.match(part(th.badge, 'dissolved'), /<span class="trend-change data-number">\+16<\/span>/);
  assert.match(part(th.summary, 'new'), /\(\+11\.5%\)/, 'the part with a base of 61 keeps its percentage');
  // a district that has only a Thai name is marked as Thai inside its English sentence
  const kkn = eventsTrendDoc(readJSON('data/events/KKN.json'), doc);
  const thaiName = partReadings(kkn, 'KKN/D/4001', {lang: 'en', nameOf: a => (a === 'KKN/D/4001' ? 'เมืองขอนแก่น' : 'Khon Kaen')});
  assert.match(thaiName.summary, /^<p class="trend-summary" data-part="new"><span lang="th" translate="no">เมืองขอนแก่น<\/span> · Registered:/);
});

test('0.6.0: the trend block of a place — question, a sentence and a badge a part, the chart, the table and the chips; nothing where nothing was counted', () => {
  const doc = trend();
  const html = trendBlock(doc, 'BKK', {lang: 'th', nameOf: a => (a === 'TH' ? 'ประเทศไทย' : 'กรุงเทพมหานคร')});
  assert.match(html, /^<div class="trend" data-schema="citymeter-trend\/1" data-measure="companies"/);
  assert.equal(html.match(/class="trend-summary"/g).length, 2);
  assert.match(html, /class="trend-part-badges"/);
  assert.match(html, /<details class="trend-table-fold"><summary>ดูเป็นตาราง<\/summary>/);
  assert.match(html, /data-trend-chip="5y" aria-pressed="true"/);
  assert.equal(chipFor(doc, 'BKK'), '5y');
  assert.equal(chipFor(doc, 'BKK', '1y'), '1y');
  assert.equal(chipFor(doc, 'BKK', '10y'), '5y', 'a chip the place does not offer falls back');
  assert.equal(trendBlock(doc, 'NOWHERE'), '');
  assert.ok(hasTrend(doc, 'TH') && !hasTrend(doc, 'NOWHERE'));
  // the country keeps the department's national figure to the last month; a province says which month is left blank
  assert.match(lastLine(doc, 'TH'), /ข้อมูลล่าสุด พ\.ย\. 2569/);
  assert.match(lastLine(doc, 'BKK'), /จดใหม่ พ\.ย\. 2569 · เลิก ต\.ค\. 2569 \(พ\.ย\. 2569 นับไม่ครบ จึงเว้นว่าง\)/);
  assert.match(lastLine(doc, 'BKK', 'en'), /registered Nov 2026 · dissolved Oct 2026 \(Nov 2026 was not fully counted and is left blank\)/);
  const period = trendPeriod(doc, 'th');
  assert.match(period.period, /2563.*2569/);
  assert.ok(period.compiled);
});

test('0.6.0: two families of measures; the page opens on the direction of new registrations and an unknown measure falls back to it', () => {
  assert.deepEqual(FAMILIES.map(f => f.key), ['trend', 'place']);
  assert.equal(DEFAULT_MEASURE, 'newChange');
  assert.deepEqual(FAMILY_DEFAULT, {trend: 'newChange', place: 'hq'});
  assert.equal(STOCK_MEASURE, 'hq');
  assert.deepEqual(MEASURES.filter(isTrend).map(m => [m.key, m.part, m.kind, m.scale]),
    [['newChange', 'new', 'change', 'delta'], ['new12', 'new', 'count', 'count'], ['closed12', 'dissolved', 'count', 'count']]);
  assert.deepEqual(MEASURES.filter(m => !isTrend(m)).map(m => m.key), ['hq', 'br', 'est', 'hqMulti']);
  assert.equal(measureOf('no-such-measure').key, 'newChange');
  assert.equal(familyOf('newChange'), 'trend');
  assert.equal(familyOf('hq'), 'place');
  for (const m of MEASURES) assert.ok(m.th && m.en && m.unitTh && m.unitEn, m.key);
});

test('0.6.0: the screen — the family switch on the map, the finding for a phone, the compare tray with its table button, one measure list', () => {
  const html = readText('index.html');
  assert.match(html, /<section id="map-aha"[^>]*hidden/);
  const families = [...html.matchAll(/data-family="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(families, ['trend', 'place']);
  for (const id of ['insights', 'insight-title', 'chart-scope', 'toggle-insights', 'open-table', 'insight-content', 'compare-tabs', 'chart', 'legend-areas', 'measure']) {
    assert.equal(html.match(new RegExp(`id="${id}"`, 'g'))?.length, 1, id);
  }
  assert.ok(html.indexOf('id="open-table"') > html.indexOf('id="insights"'), 'the table opens from the tray');
  assert.doesNotMatch(html, /class="sheet-actions"/);
  const css = readText('styles.css');
  assert.doesNotMatch(css, /--bottom-panel-height:\s*0px/, 'the shell sets the height of the tray; the page never pins it to 0');
  // every fixed Thai text of the page has its English
  const dict = readText('js/lang-en.js');
  for (const th of ['เพิ่มหรือลด', 'มีกี่แห่ง', 'เปรียบเทียบพื้นที่', 'เปิดกราฟ', 'ตัววัดบนแผนที่', 'ข้อค้นพบของมุมมองนี้', 'แผนที่บอกอะไร']) {
    assert.ok(dict.includes(`'${th}':`), th);
    assert.ok(html.includes(th), th);
  }
});

test('0.6.0: “ถาม Google AI” asks Google Search (never AI Mode), by public names only; a withheld name is never searched', () => {
  const all = [
    contextActions({kind: 'country'}, 'th'), contextActions({kind: 'province', province: 'ขอนแก่น'}, 'th'),
    contextActions({kind: 'area', province: 'ขอนแก่น', place: 'อำเภอเมืองขอนแก่น'}, 'th'),
    contextActions({kind: 'building', province: 'กรุงเทพมหานคร', place: 'เขตปทุมวัน', name: 'อาคารตัวอย่าง', point: {lat: 13.7463, lon: 100.5347}}, 'th'),
    contextActions({kind: 'company', name: 'บริษัท ตัวอย่าง จำกัด'}, 'en'),
  ];
  for (const list of all) {
    assert.equal(list[0].id, 'ai');
    for (const a of list) {
      assert.match(a.href, /^https:\/\/www\.google\.com\/(search\?q=|maps\/)/);
      assert.doesNotMatch(a.href, /udm=50/);
    }
  }
  assert.deepEqual(all[3].map(a => a.id), ['ai', 'maps', 'streetview']);
  assert.deepEqual(all[0].map(a => a.id), ['ai']);
  assert.ok(decodeURIComponent(all[4][0].href).includes('บริษัท ตัวอย่าง จำกัด'), 'a registered Thai name stays as it is on the English page');
  assert.deepEqual(contextActions({kind: 'company', name: 'ห้างหุ้นส่วนสามัญ (ไม่แสดงชื่อ)'}, 'th'), []);
  assert.equal(actionBar({kind: 'company', name: 'ไม่แสดงชื่อ'}, 'th'), '');
  assert.match(actionBar({kind: 'country'}, 'th'), /target="_blank" rel="noopener noreferrer"/);
});
