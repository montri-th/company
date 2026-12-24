#!/usr/bin/env node
/**
 * CityMETER · Company — the page's trend file and the readings of the districts (0.6.0).
 *
 *   node scripts/build/trend.mjs            writes data/trend/companies.json and data/trend/companies-district-readings.json
 *   node scripts/build/trend.mjs --check    builds both again and compares them, byte for byte, with the repository's
 *
 * Inputs are files of this repository only (no sheet, no export, no API): data/series.json (the national and province
 * months, scripts/build/series.py and events.py --patch-series), data/events/<ABBR>.json with their meta.json (the
 * districts, scripts/build/events.py) and data/index.json (the province and district codes).
 *
 * data/trend/companies.json is `citymeter-trend/1` (the hub's docs/time-series/trend.schema.json; check it with the
 * hub's scripts/check-trend.mjs): juristic persons registered and dissolved at the Department of Business Development
 * by month, the country and the 77 provinces, with the measure id and the parts of Administrative Area's file of the
 * same measure, so another page or Yolk can read this file in its place.
 * data/trend/companies-district-readings.json is the reading of every district (js/trend-data.js `readingsFile`); it
 * is not a trend file, so the hub's checker is given data/trend/companies.json by name.
 *
 * The build stops when a province of the events files differs from data/series.json in any month from Jan 2022, when a
 * province or a district is not in data/index.json, or when the months in which the provinces do not add up to the
 * national figure are not exactly the ones the notes of the file name.
 */
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, mkdirSync, readdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {TREND_SCHEMA} from '../../js/shell/trend.js';
import {TREND_FILE, TREND_ID, READINGS_FILE, PARTS, eventsTrendDoc, readingsFile} from '../../js/trend-data.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = path => readFileSync(join(ROOT, path));
const json = path => JSON.parse(read(path).toString('utf8'));
const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');
const fail = message => { console.error(`trend build: ${message}`); process.exit(1); };

/**
 * When the data/series.json that is read was written (its last commit), by its SHA-256. A changed series file must be
 * given its time here before the trend file can be built from it: the page prints this day as the day the data was put
 * together.
 */
const SERIES_WRITTEN = Object.freeze({
  '21ab35183617b262a00ee8a792928dd3219b21691658d8b1576e6a29e6da37a0': '2026-12-14T01:55:42+07:00',
});
/** The months in which the provinces (and the events that name none) do not add up to the national figure, as DATA_METHOD.md §5 and §11 record them. */
const KNOWN_SUM_DIFFERENCES = Object.freeze({
  new: Object.freeze({'2021-02': 20, '2023-10': -1, '2023-11': -1, '2024-09': -1}),
  dissolved: Object.freeze({'2022-12': 1115}),
});
const KEY = Object.freeze({new: 'new', dissolved: 'closed'});

const row = (period, value, part) => (Number.isFinite(value) ? [period, value, value === 0 ? 'measured_zero' : 'measured', part] : [period, null, 'no_data', part]);

export function build() {
  const seriesBytes = read('data/series.json');
  const seriesHash = sha256(seriesBytes);
  const written = SERIES_WRITTEN[seriesHash];
  if (!written) fail(`data/series.json ${seriesHash} has no time in SERIES_WRITTEN`);
  const series = JSON.parse(seriesBytes.toString('utf8'));
  const index = json('data/index.json');
  const eventsMeta = json('data/events/meta.json');
  const dbd = series.dbd, months = dbd.months;
  const provinceIds = index.provinces.map(p => p.id).sort();
  if (JSON.stringify(Object.keys(dbd.byProvince).sort()) !== JSON.stringify(provinceIds)) fail('the provinces of data/series.json are not the 77 of data/index.json');

  // the country and the provinces, one row a month and a part
  const areas = {TH: PARTS.flatMap(p => months.map((m, i) => row(m, dbd.national[KEY[p.id]][i], p.id)))};
  for (const id of provinceIds) areas[id] = PARTS.flatMap(p => months.map((m, i) => row(m, dbd.byProvince[id][KEY[p.id]][i], p.id)));

  // gate: the provinces and the events that name none against the national figure, month by month
  const differences = {new: {}, dissolved: {}};
  for (const p of PARTS) {
    months.forEach((m, i) => {
      const values = provinceIds.map(id => dbd.byProvince[id][KEY[p.id]][i]);
      const national = dbd.national[KEY[p.id]][i];
      if (!Number.isFinite(national) || values.some(v => !Number.isFinite(v))) return;
      const unknown = dbd.unknownProvince?.[KEY[p.id]]?.[i];
      const total = values.reduce((s, v) => s + v, 0) + (Number.isFinite(unknown) ? unknown : 0);
      if (total !== national) differences[p.id][m] = total - national;
    });
    if (JSON.stringify(differences[p.id]) !== JSON.stringify(KNOWN_SUM_DIFFERENCES[p.id])) fail(`${p.id}: provinces against the national figure differ in ${JSON.stringify(differences[p.id])}, the notes name ${JSON.stringify(KNOWN_SUM_DIFFERENCES[p.id])}`);
  }
  const blankMonths = Object.fromEntries(PARTS.map(p => [p.id, months.filter((m, i) => provinceIds.every(id => !Number.isFinite(dbd.byProvince[id][KEY[p.id]][i])))]));
  const gaps = (dbd.gaps || []).map(g => ({month: g.month, part: g.key === 'new' ? 'new' : 'dissolved', rows: g.rows}));
  for (const p of PARTS) {
    const named = gaps.filter(g => g.part === p.id).map(g => g.month);
    if (JSON.stringify(blankMonths[p.id]) !== JSON.stringify(named)) fail(`${p.id}: blank in every province in ${blankMonths[p.id]}, data/series.json names ${named}`);
  }
  const noProvince = months.reduce((s, m, i) => s + (m >= '2022-01' && Number.isFinite(dbd.unknownProvince?.new?.[i]) ? dbd.unknownProvince.new[i] : 0), 0);

  const doc = {
    schema: TREND_SCHEMA,
    measure: {id: TREND_ID, th: 'นิติบุคคลจดทะเบียนใหม่และเลิก', en: 'Juristic persons registered and dissolved', unit: 'ราย', unitEn: 'juristic persons', denominator: null, kind: 'S3', additive: true,
      parts: PARTS.map(p => ({...p}))},
    source: {
      name: 'กรมพัฒนาธุรกิจการค้า · รายการจดทะเบียนจัดตั้งและจดทะเบียนเลิกรายเดือน และรายงานรายเดือน (ทะเบียนวิจัย CityMETER Company)',
      url: 'https://opendata.dbd.go.th/',
      file: 'montri-th/company:data/series.json',
      retrievedAt: written,
      sha256: seriesHash,
      release: `${series.meta?.release || ''} · ${eventsMeta.release}`.replace(/^ · /, ''),
      rights: 'ข้อมูลเปิดของกรมพัฒนาธุรกิจการค้า (data.go.th · opendata.dbd.go.th)',
    },
    time: {mode: 'MONTH', grain: 'month', start: months[0], end: months.at(-1), preliminaryFrom: null, calendar: 'gregorian'},
    boundary: {level: 'province', version: 'ขอบและรหัสจังหวัดของ CityMETER · 77 จังหวัด'},
    segments: [{id: 'dbd', from: months[0], to: months.at(-1),
      definition: 'นิติบุคคลที่จดทะเบียนจัดตั้งใหม่ และที่จดทะเบียนเลิก กับกรมพัฒนาธุรกิจการค้า นับตามจังหวัดที่ตั้งสำนักงานใหญ่ตอนจด (ทุกนิติบุคคลที่จดกับกรม ไม่เฉพาะที่จด VAT)',
      definitionEn: 'Juristic persons newly registered, and those whose dissolution was registered, at the Department of Business Development, by the head-office province at registration (every juristic person registered there, not only VAT registrants)'}],
    areas,
    parents: Object.fromEntries(provinceIds.map(id => [id, 'TH'])),
    display: {chart: 'inout', transform: 'none', scale: 'landometer-series-10-v8',
      question: 'ที่นี่มีนิติบุคคลจดใหม่และเลิกมากหรือน้อยกว่าปีก่อน', questionEn: 'Are more juristic persons registered and dissolved here than the year before', table: true},
    direction: {rule: 'monthly-12v12', flatPct: 2, minMeasured: 22, consistency: [80, 60]},
    notes: [
      'นับทุกนิติบุคคลที่จดทะเบียนจัดตั้งหรือจดทะเบียนเลิกกับกรมพัฒนาธุรกิจการค้า ไม่เฉพาะที่จด VAT ห้ามบวกกับจำนวนผู้จด VAT',
      'เลิก = จดทะเบียนเลิกกับกรมพัฒนาธุรกิจการค้า เป็นชุดของแหล่งนี้ ไม่เทียบกับ “เลิก” ของชุดข้อมูลอื่น',
      'ประเทศ: ปี 2563–2564 จากรายงานรายเดือนที่กรมประกาศ ตั้งแต่ ม.ค. 2565 จากไฟล์รายการรายเดือน · จังหวัด: ปี 2563–2564 จากยอดรายจังหวัดของกรม ตั้งแต่ ม.ค. 2565 เป็นผลรวมอำเภอของจังหวัดกับรายการที่ระบุอำเภอไม่ได้ จากไฟล์รายการชุดเดียวกัน',
      `รายการที่ระบุจังหวัดไม่ได้อยู่ในยอดประเทศเท่านั้น (จดใหม่ ${noProvince} รายการ ตั้งแต่ ม.ค. 2565)`,
      ...gaps.map(g => `${g.month}: รายการ${g.part === 'new' ? 'จดใหม่' : 'เลิก'} ${g.rows} รายการอ่านเลขทะเบียนไม่ได้ ทุกจังหวัดจึงเป็น no_data ยอดประเทศคงตามกรม`),
      'ผลรวม 77 จังหวัดกับยอดประเทศต่างกันในบางเดือน คงไว้ทั้งสองค่า: จดใหม่ 2021-02 จังหวัดรวมมากกว่า 20 ราย · 2023-10 2023-11 และ 2024-09 จังหวัดรวมน้อยกว่า 1 ราย · เลิก 2022-12 ไฟล์รายการมีมากกว่ายอดประเทศของกรม 1,115 ราย',
    ],
  };

  // the districts: every province file read as the same contract, checked against the province series from Jan 2022
  const docs = [];
  const districts = new Set(index.districts.code);
  const files = readdirSync(join(ROOT, 'data/events')).filter(f => /^[A-Z]{2,4}\.json$/.test(f)).sort();
  if (JSON.stringify(files.map(f => f.slice(0, -5))) !== JSON.stringify(provinceIds)) fail('data/events does not hold one file for each of the 77 provinces');
  for (const f of files) {
    const file = json(`data/events/${f}`);
    const d = eventsTrendDoc(file, doc);
    if (!d) fail(`data/events/${f}: not an events file`);
    const byPeriod = new Map(doc.areas[file.p].map(r => [`${r[0]}|${r[3]}`, r]));
    for (const r of d.areas[file.p]) {
      const s = byPeriod.get(`${r[0]}|${r[3]}`);
      if (!s || s[1] !== r[1] || s[2] !== r[2]) fail(`${file.p} ${r[0]} ${r[3]}: events ${r[1]} ${r[2]}, data/series.json ${s?.[1]} ${s?.[2]}`);
    }
    for (const at of Object.keys(d.areas)) { const code = at.split('/D/')[1]; if (code && !districts.has(code)) fail(`${at}: not a district of data/index.json`); }
    docs.push(d);
  }
  const readings = readingsFile(docs, {built: eventsMeta.builtOn || '', release: eventsMeta.release || ''});
  if (Object.keys(readings.d).length !== districts.size) fail(`${Object.keys(readings.d).length} districts read, data/index.json has ${districts.size}`);

  return {[TREND_FILE]: `${JSON.stringify(doc)}\n`, [READINGS_FILE]: `${JSON.stringify(readings)}\n`};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = build();
  const check = process.argv.includes('--check');
  let differ = 0;
  for (const [path, text] of Object.entries(out)) {
    if (check) {
      let now = '';
      try { now = read(path).toString('utf8'); } catch { now = ''; }
      const same = now === text;
      if (!same) differ++;
      console.log(`${same ? 'same' : 'DIFFERS'}  ${path}  ${Buffer.byteLength(text)} bytes  sha256 ${sha256(Buffer.from(text))}`);
    } else {
      mkdirSync(dirname(join(ROOT, path)), {recursive: true});
      writeFileSync(join(ROOT, path), text);
      console.log(`wrote  ${path}  ${Buffer.byteLength(text)} bytes  sha256 ${sha256(Buffer.from(text))}`);
    }
  }
  if (differ) process.exit(1);
}
