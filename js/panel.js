/**
 * CityMETER · Company — the panel (pure HTML strings). Pictures first, short words: a finding with its number, tiles of
 * one number each, bars and charts, then the lists; one provenance line per view (dataset · source · date · boundary).
 *
 * Levels: the country (77 provinces) → a province (its districts and subdistricts) → a district → a subdistrict, and a
 * juristic person opened from the search or a list (its establishments by province).
 */
import {esc, num, pct, compact, tg} from './format.js';
import {L, isEnglish, MEASURES, FORMS, OTHER_FORM, PROVENANCE, SCOPE_NOTE, nameOf, unitWord} from './measures.js';
import {rankOf, levelOf, areaKm2, valueOf, unitValue} from './model.js';
import {birthsDeaths, birthsDeathsYears, stackedYears, barList, partsBar, monthLabel, yearLabel} from './charts.js';
import {dateParts, formIndex, lastWindow} from './lists.js';
import {actionBar} from './ask.js';

export {esc, num};
const EN = isEnglish();
const th = name => (EN ? ' lang="th"' : '');

export const provinceName = p => (p ? (EN && p.en ? p.en : p.th) : '');
export const districtName = (d, {word = false} = {}) => {
  if (!d) return '';
  if (EN && d.en) return word ? `${d.en} District` : d.en;
  if (!word || EN) return d.th;
  return `${d.p === 'BKK' ? 'เขต' : 'อำเภอ'}${d.th}`;
};
export const unitName = (index, i, {word = false} = {}) => {
  const u = index.units;
  if (EN && u.en[i]) return u.en[i];
  if (!word || EN) return u.th[i];
  return `${u.p[i] === 'BKK' ? 'แขวง' : 'ตำบล'}${u.th[i]}`;
};
export const nameAttr = (en) => (EN && !en ? ' lang="th" translate="no"' : '');
export const KEEP_TH = ' lang="th" translate="no"';
export const companyName = c => c?.n || '';
const formOf = f => FORMS[f] ? L(FORMS[f].th, FORMS[f].en) : L(OTHER_FORM.th, OTHER_FORM.en);
/** What an entity is: a juristic person of one of the four DBD forms, or another VAT registrant (company-r5). */
const kindOf = f => (FORMS[f] ? L('นิติบุคคล', 'Juristic person') : L('ผู้ประกอบการที่จด VAT', 'VAT registrant'));

export function aha({eyebrow, number, headline, copy = '', actions = ''}) {
  return `<section class="aha" aria-label="${esc(eyebrow)}"><p class="eyebrow">${esc(eyebrow)}</p>
<p class="aha-number data-number">${esc(number)}</p><p class="aha-headline">${headline}</p>${copy ? `<p class="aha-copy">${copy}</p>` : ''}${actions ? `<div class="aha-actions">${actions}</div>` : ''}</section>`;
}
export function tiles(list) {
  return `<ul class="li-tiles co-tiles">${list.filter(Boolean).map(t => `<li class="li-tile"><span class="li-tile-top data-number">${esc(t.value)}</span><span class="li-tile-label">${esc(t.label)}</span>${t.sub ? `<span class="li-tile-sub">${esc(t.sub)}</span>` : ''}</li>`).join('')}</ul>`;
}
export const section = (title, body, note = '') => (body ? `<section class="section"><h3 class="section-heading">${esc(title)}</h3>${body}${note ? `<p class="hint">${note}</p>` : ''}</section>` : '');
export const btn = (action, id, label, name = '', nameEn = '') => `<button type="button" class="btn" data-action="${esc(action)}" data-id="${esc(id)}">${name && nameAttr(nameEn) ? `${esc(label)}<span${nameAttr(nameEn)}>${esc(name)}</span>` : esc(`${label}${name}`)}</button>`;

export function provenance(extra = '') {
  return `<p class="provenance"><strong>${esc(L('ที่มา', 'Source'))}</strong> ${esc(PROVENANCE.dataset())} · ${esc(PROVENANCE.source())} · ${esc(PROVENANCE.date())} · ${esc(PROVENANCE.boundary())}${extra ? ` · ${extra}` : ''} · <button type="button" class="link-button" data-action="open-help" data-section="method">${esc(L('วิธีนับ', 'How it counts'))}</button></p>`;
}
const scope = () => `<p class="hint co-scope">${esc(SCOPE_NOTE())}</p>`;
/** The way from the counts to the registrations and dissolutions over time (0.6.0: the other family of measures). */
const toTrend = () => `<p class="co-switch"><button type="button" class="btn quiet" data-action="set-family" data-id="trend">${esc(L('ดูว่าจดใหม่และเลิกเพิ่มหรือลด', 'See whether registrations and dissolutions rise or fall'))}</button></p>`;
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const dayLabel = iso => { const [y, m, d] = String(iso || '').split('-').map(Number); if (!y) return ''; return EN ? new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'}) : `${d} ${TH_MONTHS[m - 1]} ${y + 543}`; };
/** DBD's count of active juristic persons beside this release's count: a benchmark across sources and dates, not a match rate. */
function benchmark(series, key, vat) {
  const b = series?.bench?.[key];
  if (!b || !Number.isFinite(b.dbd)) return '';
  return `<p class="hint co-bench">${esc(L(`เทียบ: กรมพัฒนาธุรกิจการค้ารายงานนิติบุคคลดำเนินกิจการ ${num(b.dbd)} ราย (${dayLabel(b.asOf)}) · ชุดนี้นับที่จด VAT ${num(vat)} ราย (13 พ.ย. 2569) ต่างแหล่งและต่างวันที่ จึงไม่ใช่อัตราจับคู่รายเลข`,
    `Benchmark: the Department of Business Development reports ${num(b.dbd)} active juristic persons (${dayLabel(b.asOf)}); this release counts ${num(vat)} registered for VAT (13 Nov 2026) — different sources and dates, not a match rate`))}</p>`;
}

/* ---------- shared blocks ---------- */
function formsBlock(forms, hq) {
  const parts = FORMS.map((f, k) => ({label: L(f.th, f.en), value: forms[k] || 0, series: f.series}));
  // 0.5.2: head offices outside the four DBD forms (company-r5) — the rest of the head offices, never hidden
  const rest = Number.isFinite(hq) ? hq - parts.reduce((t, p) => t + p.value, 0) : 0;
  if (rest > 0) parts.push({label: L(OTHER_FORM.th, OTHER_FORM.en), value: rest, series: OTHER_FORM.series});
  return partsBar(parts);
}
function companiesList(list, {unitTh = 'แห่ง', unitEn = 'establishments', limit = 8} = {}) {
  if (!list?.length) return '';
  return barList(list.slice(0, limit).map(([id, name, n]) => ({id, name, value: n, lang: EN ? 'th' : '', action: 'open-company'})), {unit: L(unitTh, unitEn)});
}
/**
 * The yearly VAT chart of the country or a province. The monthly registrations and dissolutions moved to the trend
 * family in 0.6.0 (js/panel-trend.js, read by the shared trend module); `withEvents` draws the chart of 0.5.x here only
 * when the page's trend file did not arrive, so the months are never lost with it.
 */
function seriesBlocks(series, key, {withEvents = false} = {}) {
  if (!series) return section(L('อนุกรมเวลา', 'Time series'), `<p class="hint">${esc(L('ยังไม่มีอนุกรมเวลาในรุ่นนี้', 'No time series in this release yet'))}</p>`);
  let out = '';
  const dbd = series.dbd, vat = series.vat;
  let dbdRec = key ? dbd?.byProvince?.[key] : dbd?.national;
  if (withEvents && dbd?.months?.length && dbdRec) {
    // a province series starts where the province files start (earlier months exist only as national totals)
    const first = Math.max(0, dbdRec.new.findIndex((v, i) => Number.isFinite(v) || Number.isFinite(dbdRec.closed[i])));
    const months = dbd.months.slice(first);
    dbdRec = {new: dbdRec.new.slice(first), closed: dbdRec.closed.slice(first)};
    const lastIdx = months.length - 1;
    // 0.5.0: each 12-month window ends at the last month that was counted (a gap month is never added as zero)
    const nw = lastWindow(dbdRec.new, 12), cw = lastWindow(dbdRec.closed, 12);
    const change = nw.sum != null && nw.prev ? (nw.sum - nw.prev) / nw.prev * 100 : null;
    const chart = birthsDeaths({months, up: dbdRec.new, down: dbdRec.closed, upLabel: L('จดทะเบียนใหม่', 'new registrations'), downLabel: L('จดทะเบียนเลิก', 'dissolutions'), gapLabel: L('นับไม่ครบ จึงเว้นว่าง', 'not fully counted, left blank')});
    const figure = (w, th, en, extra = '') => (w.sum == null ? '' : `<span><strong class="data-number">${esc(num(w.sum))}</strong> ${esc(L(`${th} 12 เดือนถึง ${monthLabel(months[w.end])}`, `${en} in the 12 months to ${monthLabel(months[w.end])}`))}${extra}</span>`);
    const unk = key ? (dbd.unknownProvince?.new || []).reduce((t, v, i) => t + (dbd.months[i] >= '2022-01' && Number.isFinite(v) ? v : 0), 0)
      + (dbd.unknownProvince?.closed || []).reduce((t, v, i) => t + (dbd.months[i] >= '2022-01' && Number.isFinite(v) ? v : 0), 0) : 0;
    const gaps = key ? (dbd.gaps || []) : [];
    const gapTh = gaps.map(g => `${monthLabel(g.month)} รายการ${g.key === 'new' ? 'จดใหม่' : 'จดเลิก'} ${num(g.rows)} รายการอ่านเลขทะเบียนไม่ได้ จังหวัดจึงเว้นว่าง (ยอดประเทศยังนับ)`).join(' · ');
    const gapEn = gaps.map(g => `${monthLabel(g.month)}: ${num(g.rows)} ${g.key === 'new' ? 'registration' : 'dissolution'} rows have a number that could not be read, so provinces are left blank (the national total counts them)`).join(' · ');
    out += section(L('นิติบุคคลจดใหม่และจดเลิก รายเดือน', 'New registrations and dissolutions, by month'),
      `<div class="co-legend"><span><i class="ts-up-key"></i>${esc(L('จดใหม่', 'New'))}</span><span><i class="ts-down-key"></i>${esc(L('จดเลิก', 'Dissolved'))}</span></div>${chart}
<p class="co-figures">${figure(nw, 'จดใหม่', 'new', change != null ? ` <span class="co-delta ${change >= 0 ? 'is-up' : 'is-down'} data-number">${esc(`${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(1)}%`)}</span>` : '')}${figure(cw, 'จดเลิก', 'dissolved')}</p>`,
      esc(key ? L(`กรมพัฒนาธุรกิจการค้า ไฟล์รายการจดทะเบียนรายเดือน ${monthLabel(months[0])}–${monthLabel(months[lastIdx])} ตามจังหวัดที่ตั้งสำนักงานใหญ่ตอนจด${unk ? ` (ตั้งแต่ 2565 มี ${num(unk)} รายการที่ระบุจังหวัดไม่ได้ อยู่ในยอดประเทศเท่านั้น)` : ''}${gapTh ? ` · ${gapTh}` : ''} · % เทียบ 12 เดือนก่อนหน้า`,
        `Department of Business Development monthly event files, ${monthLabel(months[0])}–${monthLabel(months[lastIdx])}, by the head-office province at registration${unk ? ` (from 2022, ${num(unk)} events name no province and are in the national total only)` : ''}${gapEn ? ` · ${gapEn}` : ''} · % against the 12 months before`)
        : L(`กรมพัฒนาธุรกิจการค้า ยอดทั้งประเทศรายเดือน ${monthLabel(months[0])}–${monthLabel(months[lastIdx])} (ปี 2563–2564 จากรายงานที่ประกาศ) · % เทียบ 12 เดือนก่อนหน้า`,
        `Department of Business Development national monthly totals, ${monthLabel(months[0])}–${monthLabel(months[lastIdx])} (2020–2021 from its published reports) · % against the 12 months before`)));
  }
  const vatRec = key ? vat?.byProvince?.[key] : vat?.national;
  if (vat?.years?.length && vatRec) {
    out += section(L('สำนักงานใหญ่และสาขาที่ยังจด VAT ตามปีที่เริ่มจด', 'Head offices and branches still registered, by the year VAT began'),
      `<div class="co-legend"><span><i class="ts-a-key"></i>${esc(L('สำนักงานใหญ่', 'Head offices'))}</span><span><i class="ts-b-key"></i>${esc(L('สาขา', 'Branches'))}</span></div>${stackedYears({years: vat.years, a: vatRec.hq, b: vatRec.br, aLabel: L('สำนักงานใหญ่', 'head offices'), bLabel: L('สาขา', 'branches')})}`,
      esc(L('นับเฉพาะที่ยังอยู่ในรายชื่อ ณ ไฟล์ 13 พ.ย. 2569 (ไม่รวมที่เลิกไปแล้ว) จึงไม่ใช่จำนวนที่เปิดในแต่ละปี', 'Only those still on the list in the file of 13 Nov 2026 (those that stopped are not in it), so not the number opened each year')));
  }
  return out;
}

/* ---------- country ---------- */
export function renderCountry(c) {
  const {index, measure: m} = c;
  const N = index.national;
  const bkk = index.provinceById.get('BKK');
  const share = bkk ? bkk.hq / N.hq * 100 : null;
  const u = index.units;
  let top = -1;
  for (let i = 0; i < index.n; i++) if (top < 0 || u.hq[i] > u.hq[top]) top = i;
  const topP = index.provinceById.get(u.p[top]);
  const parts = [];
  parts.push(aha({
    eyebrow: L('ข้อค้นพบแรก', 'First finding'),
    number: pct(share, 0),
    headline: esc(L(`ของสำนักงานใหญ่ที่จด VAT อยู่ในกรุงเทพฯ`, `of the VAT-registered head offices are in Bangkok`)),
    copy: `${esc(L(`${num(bkk.hq)} จาก ${num(N.hq)} แห่ง · แต่ตำบลที่มีมากที่สุดคือ`, `${num(bkk.hq)} of ${num(N.hq)} · yet the subdistrict with the most is`))} <span${nameAttr(u.en[top])}>${esc(unitName(index, top, {word: true}))}</span> ${esc(L(`${provinceName(topP)} ${num(u.hq[top])} แห่ง`, `in ${provinceName(topP)}, ${num(u.hq[top])}`))}`,
    actions: `${btn('open-province', 'BKK', L('ดูกรุงเทพฯ', 'Open Bangkok'))}${btn('open-unit', top, L('ดู', 'Open '), unitName(index, top), u.en[top])}`,
  }));
  parts.push(tiles([
    {value: compact(N.entities), label: L('ผู้จด VAT', 'VAT registrants'), sub: L('นิติบุคคลและอื่น ๆ ไม่รวมบุคคลธรรมดา', 'juristic persons and others, no individuals')},
    {value: compact(N.est), label: L('สถานประกอบการ', 'Establishments'), sub: L('สำนักงานใหญ่ + สาขา', 'head offices + branches')},
    {value: compact(N.br), label: L('สาขา', 'Branches')},
    {value: compact(N.hqMulti), label: L('มีสาขา', 'With branches'), sub: L('มีสถานประกอบการ 2 แห่งขึ้นไป', 'two or more establishments')},
  ]));
  parts.push(scope());
  parts.push(benchmark(c.series, 'TH', N.entities));
  parts.push(seriesBlocks(c.series, '', {withEvents: !c.trend}));
  parts.push(foundedBlock(c.listsMeta?.founded, null));
  const ranked = [...index.provinces].sort((a, b) => valueOf(m.key, b) - valueOf(m.key, a)).slice(0, 10);
  parts.push(section(L(`10 จังหวัดที่มี${m.th}มากที่สุด`, `Top 10 provinces by ${m.en.toLowerCase()}`),
    barList(ranked.map(p => ({id: p.id, name: provinceName(p), value: valueOf(m.key, p), action: 'open-province'})), {unit: unitWord(m)})));
  parts.push(section(L('นิติบุคคลที่มีสถานประกอบการมากที่สุด', 'Juristic persons with the most establishments'),
    companiesList(N.topCompanies.map(([id, n, est]) => [id, n, est]), {limit: 10}),
    esc(L('สถานประกอบการที่จด VAT แยกรหัสสาขา เช่น จุดบริการหรือร้านสาขา ไม่ใช่จำนวนพนักงานหรือยอดขาย', 'VAT establishments by branch number, such as service points or shops; not staff or sales'))));
  parts.push(section(L('สำนักงานใหญ่ตามรูปแบบนิติบุคคล', 'Head offices by legal form'), formsBlock(N.forms, N.hq)));
  if (N.unassigned) parts.push(`<p class="hint">${esc(L(`จัดเข้าตำบล/แขวงไม่ได้ ${num(N.unassigned.subdistrict)} แถว (ชื่อแขวงเดิมของบางบอนและบางนาที่ถูกแบ่งใหม่) นับในระดับเขตแทน · ไม่มีจังหวัด ${num(N.unassigned.province)} แถว`,
    `${num(N.unassigned.subdistrict)} rows have no subdistrict (old khwaeng names of Bang Bon and Bang Na that were split) and count at district level · ${num(N.unassigned.province)} row has no province`))}</p>`);
  if (c.trend) parts.push(toTrend());
  parts.push(actionBar({kind: 'country'}));
  parts.push(provenance());
  return parts.join('');
}

/* ---------- province ---------- */
export function renderProvince(c, id) {
  const {index, measure: m} = c;
  const p = index.provinceById.get(id);
  if (!p) return '';
  const values = index.provinces.map(x => valueOf(m.key, x));
  const rank = rankOf(values, valueOf(m.key, p));
  const N = index.national;
  const list = index.unitsByProvince.get(id) || [];
  const u = index.units;
  const topU = [...list].sort((a, b) => unitValue(index, m.key, b) - unitValue(index, m.key, a));
  const best = topU[0];
  const parts = [];
  parts.push(`<header class="li-head"><p class="eyebrow">${esc(L('จังหวัด', 'Province'))}</p><h2>${esc(provinceName(p))}</h2></header>`);
  parts.push(aha({
    eyebrow: L('อันดับในประเทศ', 'Rank in Thailand'),
    number: `#${num(rank)}`,
    headline: esc(L(`${m.th}มากเป็นอันดับ ${num(rank)} จาก 77 จังหวัด`, `${m.en}: number ${num(rank)} of the 77 provinces`)),
    copy: best != null ? `${esc(L('มากที่สุดในจังหวัด:', 'Most in the province:'))} <span${nameAttr(u.en[best])}>${esc(unitName(index, best, {word: true}))}</span> ${esc(`${num(unitValue(index, m.key, best))} ${unitWord(m)}`)}` : '',
    actions: best != null ? btn('open-unit', best, L('ดู', 'Open '), unitName(index, best), u.en[best]) : '',
  }));
  parts.push(tiles([
    {value: num(p.hq), label: L('สำนักงานใหญ่', 'Head offices'), sub: L(`${pct(p.hq / N.hq * 100)} ของประเทศ`, `${pct(p.hq / N.hq * 100)} of Thailand`)},
    {value: num(p.br), label: L('สาขา', 'Branches')},
    {value: num(p.est), label: L('สถานประกอบการ', 'Establishments')},
    {value: num(p.hqMulti), label: L('มีสาขา', 'With branches')},
  ]));
  parts.push(scope());
  parts.push(benchmark(c.series, id, p.hq));
  const ds = (index.districtsByProvince.get(id) || []).slice().sort((a, b) => valueOf(m.key, b) - valueOf(m.key, a));
  parts.push(section(L(`${id === 'BKK' ? 'เขต' : 'อำเภอ'}ที่มี${m.th}มากที่สุด`, `Districts with the most ${m.en.toLowerCase()}`),
    barList(ds.slice(0, 8).map(d => ({id: d.code, name: districtName(d), lang: EN && !d.en ? 'th' : '', value: valueOf(m.key, d), action: 'open-district'})), {unit: unitWord(m)}),
    ds.length > 8 ? esc(L(`ทั้งหมด ${num(ds.length)} ${id === 'BKK' ? 'เขต' : 'อำเภอ'} ดูได้ในรายชื่อทั้งหมด`, `All ${num(ds.length)} districts are in the full list`)) : ''));
  parts.push(seriesBlocks(c.series, id, {withEvents: !c.trend}));
  parts.push(foundedBlock(c.listsMeta?.founded, id));
  parts.push(`<p class="hint">${esc(L(`รายชื่อนิติบุคคลทุกรายอยู่ในหน้า${id === 'BKK' ? 'เขตและแขวง' : 'อำเภอและตำบล'} · เลือก${id === 'BKK' ? 'เขต' : 'อำเภอ'}ด้านล่างหรือค้นชื่อ`, 'Every juristic person is listed in the district and subdistrict views · choose a district below or search a name'))}</p>`);
  parts.push(buildingsSection(c.buildings?.byProvince.get(id)));
  parts.push(section(L('สำนักงานใหญ่ในจังหวัดที่มีสถานประกอบการมากที่สุด', 'Head offices here with the most establishments'), companiesList(p.topHQ)));
  parts.push(section(L('นิติบุคคลที่มีสาขาในจังหวัดมากที่สุด', 'Juristic persons with the most branches here'), companiesList(p.topBr, {unitTh: 'สาขา', unitEn: 'branches'})));
  parts.push(section(L('สำนักงานใหญ่ตามรูปแบบนิติบุคคล', 'Head offices by legal form'), formsBlock(p.forms, p.hq)));
  if (c.trend) parts.push(toTrend());
  parts.push(actionBar({kind: 'province', province: p.th}));
  parts.push(provenance());
  return parts.join('');
}

/* ---------- district ---------- */
export function renderDistrict(c, code) {
  const {index, measure: m} = c;
  const d = index.districtByCode.get(code);
  if (!d) return '';
  const p = index.provinceById.get(d.p);
  const peers = index.districtsByProvince.get(d.p) || [];
  const rank = rankOf(peers.map(x => valueOf(m.key, x)), valueOf(m.key, d));
  const all = index.districts.map(x => valueOf(m.key, x));
  const list = (index.unitsByDistrict.get(code) || []).slice().sort((a, b) => unitValue(index, m.key, b) - unitValue(index, m.key, a));
  const top = c.frame?.districts?.[code];
  const parts = [];
  parts.push(`<header class="li-head"><p class="eyebrow">${esc(d.p === 'BKK' ? L('เขต', 'District') : L('อำเภอ', 'District'))} · ${esc(provinceName(p))}</p><h2${nameAttr(d.en)}>${esc(districtName(d, {word: true}))}</h2></header>`);
  parts.push(aha({
    eyebrow: L('เทียบในจังหวัด', 'Within the province'),
    number: `#${num(rank)}`,
    headline: esc(L(`${m.th}มากเป็นอันดับ ${num(rank)} จาก ${num(peers.length)} ${d.p === 'BKK' ? 'เขต' : 'อำเภอ'}ใน${provinceName(p)}`, `${m.en}: number ${num(rank)} of the ${num(peers.length)} districts of ${provinceName(p)}`)),
    copy: esc(L(`อันดับ ${num(rankOf(all, valueOf(m.key, d)))} จาก ${num(all.length)} อำเภอและเขตทั่วประเทศ`, `Number ${num(rankOf(all, valueOf(m.key, d)))} of the ${num(all.length)} districts of Thailand`)),
  }));
  parts.push(tiles([
    {value: num(d.hq), label: L('สำนักงานใหญ่', 'Head offices')},
    {value: num(d.br), label: L('สาขา', 'Branches')},
    {value: num(d.est), label: L('สถานประกอบการ', 'Establishments')},
    {value: num(areaKm2(d.areaSqm), 1), label: L('ตร.กม.', 'km²')},
  ]));
  parts.push(scope());
  parts.push(section(L(`${d.p === 'BKK' ? 'แขวง' : 'ตำบล'}ใน${districtName(d, {word: true})}`, d.en ? `Subdistricts of ${d.en}` : 'Subdistricts of this district'),
    barList(list.slice(0, 12).map(i => ({id: i, name: unitName(index, i), lang: EN && !index.units.en[i] ? 'th' : '', value: unitValue(index, m.key, i), action: 'open-unit'})), {unit: unitWord(m)}),
    d.nosub ? esc(L(`อีก ${num(d.nosub)} แถวระบุได้แค่${d.p === 'BKK' ? 'เขต' : 'อำเภอ'} (ชื่อ${d.p === 'BKK' ? 'แขวง' : 'ตำบล'}เดิมก่อนแบ่งใหม่) นับรวมในยอดของ${d.p === 'BKK' ? 'เขต' : 'อำเภอ'}`, `${num(d.nosub)} more rows name only the district (an old subdistrict name before a split) and count in the district total`)) : ''));
  parts.push(buildingsSection(c.buildings?.byDistrict.get(code)));
  if (top) {
    parts.push(section(L('สำนักงานใหญ่ที่มีสถานประกอบการมากที่สุด', 'Head offices here with the most establishments'), companiesList(top.hq)));
    parts.push(section(L('นิติบุคคลที่มีสาขาที่นี่มากที่สุด', 'Juristic persons with the most branches here'), companiesList(top.br, {unitTh: 'สาขา', unitEn: 'branches'})));
  }
  if (c.trend) parts.push(toTrend());
  parts.push(actionBar({kind: 'area', place: districtName(d, {word: true}), province: provinceName(p)}));
  parts.push(areaListsShell());
  parts.push(provenance());
  return parts.join('');
}

/* ---------- subdistrict ---------- */
/** Districts whose rows known only to the district use khwaeng names from before the split (Bang Na 1047, Bang Bon 1050). */
const OLD_SUBDISTRICT_NAMES = new Set(['1047', '1050']);
/**
 * A lower bound where rows of the district can be placed only in the district: some may be here, as Yolk answers
 * “at least” for such an area (company-r2 release, 2026-12-13). The reason is named only where it holds for every such
 * row — Bang Na and Bang Bon (0.5.3). Elsewhere it varies (อ.ภูเวียง's row writes a subdistrict and postcode of
 * อ.เมืองขอนแก่น), so none is claimed. company-r6 (0.5.6) placed company-r5's eight rows of seven districts in the
 * subdistricts their RD address names.
 */
export function lowerBoundLine(d) {
  if (!(d?.nosub > 0)) return '';
  const bkk = d.p === 'BKK', dw = bkk ? 'เขต' : 'อำเภอ', uw = bkk ? 'แขวง' : 'ตำบล', old = OLD_SUBDISTRICT_NAMES.has(d.code);
  return `<p class="hint co-lower-bound">${esc(L(
    `อย่างน้อยเท่านี้: อีก ${num(d.nosub)} แถวใน${districtName(d, {word: true})}ระบุได้แค่${dw}${old ? ` (ชื่อ${uw}เดิมก่อนแบ่งใหม่)` : ''} บางแถวอาจอยู่ใน${uw}นี้`,
    `At least these: ${num(d.nosub)} more row${d.nosub === 1 ? '' : 's'} of ${d.en || 'this district'} can be placed only in the district${old ? ` (${bkk ? 'khwaeng' : 'subdistrict'} names from before the split)` : ''}; some may be in this ${bkk ? 'khwaeng' : 'subdistrict'}`))}</p>`;
}

export function renderUnit(c, i) {
  const {index, measure: m} = c;
  const u = index.units;
  const p = index.provinceById.get(u.p[i]);
  const d = index.districtByCode.get(u.d[i]);
  const inProv = (index.unitsByProvince.get(u.p[i]) || []).map(j => unitValue(index, m.key, j));
  const rank = rankOf(inProv, unitValue(index, m.key, i));
  const allValues = u[m.key];
  const top = c.frame?.top?.[String(i)];
  const word = u.p[i] === 'BKK' ? L('แขวง', 'Khwaeng') : L('ตำบล', 'Subdistrict');
  const parts = [];
  parts.push(`<header class="li-head"><p class="eyebrow">${esc(word)} · ${esc(districtName(d, {word: true}))} · ${esc(provinceName(p))}</p><h2${nameAttr(u.en[i])}>${esc(unitName(index, i, {word: true}))}</h2><div data-locator></div></header>`);
  parts.push(aha({
    eyebrow: L('เทียบในจังหวัด', 'Within the province'),
    number: `#${num(rank)}`,
    headline: esc(L(`${m.th}มากเป็นอันดับ ${num(rank)} จาก ${num(inProv.length)} ${u.p[i] === 'BKK' ? 'แขวง' : 'ตำบล'}ใน${provinceName(p)}`, `${m.en}: number ${num(rank)} of the ${num(inProv.length)} subdistricts of ${provinceName(p)}`)),
    copy: esc(L(`อันดับ ${num(rankOf(allValues, unitValue(index, m.key, i)))} จาก ${num(allValues.length)} ตำบลและแขวงทั่วประเทศ`, `Number ${num(rankOf(allValues, unitValue(index, m.key, i)))} of the ${num(allValues.length)} subdistricts of Thailand`)),
    actions: d ? btn('open-district', d.code, L('ดู', 'Open '), districtName(d, {word: true}), d.en) : '',
  }));
  parts.push(tiles([
    {value: num(u.hq[i]), label: L('สำนักงานใหญ่', 'Head offices')},
    {value: num(u.br[i]), label: L('สาขา', 'Branches')},
    {value: num(u.est[i]), label: L('สถานประกอบการ', 'Establishments')},
    {value: num(areaKm2(u.areaSqm[i]), areaKm2(u.areaSqm[i]) < 10 ? 2 : 1), label: L('ตร.กม.', 'km²')},
  ]));
  const lower = lowerBoundLine(d);
  if (lower) parts.push(lower);
  parts.push(scope());
  parts.push(buildingsSection(c.buildings?.byUnit.get(i)));
  if (top) {
    parts.push(section(L('สำนักงานใหญ่ที่นี่ที่มีสถานประกอบการมากที่สุด', 'Head offices here with the most establishments'), companiesList(top.hq),
      top.hq?.length ? '' : esc(L('สำนักงานใหญ่ที่นี่ไม่มีสาขา', 'No head office here has a branch'))));
    parts.push(section(L('นิติบุคคลที่มีสาขาที่นี่มากที่สุด', 'Juristic persons with the most branches here'), companiesList(top.br, {unitTh: 'สาขา', unitEn: 'branches'})));
  } else if (!c.frameReady) parts.push(`<p class="hint">${esc(L('กำลังโหลดรายชื่อนิติบุคคล…', 'Loading the juristic persons…'))}</p>`);
  parts.push(section(L('สำนักงานใหญ่ตามรูปแบบนิติบุคคล', 'Head offices by legal form'), formsBlock(u.forms[i], u.hq[i])));
  if (c.trend) parts.push(toTrend());
  parts.push(actionBar({kind: 'area', place: `${unitName(index, i, {word: true})} ${districtName(d, {word: true})}`, province: provinceName(p)}));
  parts.push(areaListsShell());
  parts.push(provenance());
  return parts.join('');
}

/* ---------- a juristic person ---------- */
export function renderCompany(c, co) {
  const {index} = c;
  if (!co) return `<p class="hint">${esc(L('กำลังโหลดนิติบุคคล…', 'Loading…'))}</p>`;
  const [hp, hd, hs] = co.hq || [];
  const p = index.provinceById.get(hp), d = index.districtByCode.get(hd), si = index.byCode.get(hs);
  const where = [si != null ? unitName(index, si, {word: true}) : '', d ? districtName(d, {word: true}) : '', p ? provinceName(p) : ''].filter(Boolean).join(' · ');
  const provs = co.p.map(([id, n]) => ({id, name: provinceName(index.provinceById.get(id)), value: n, action: 'open-province'}));
  const parts = [];
  parts.push(`<header class="li-head"><p class="eyebrow">${esc(kindOf(co.f))} · ${esc(formOf(co.f))}</p><h2${KEEP_TH}>${esc(co.n)}</h2><p class="hint data-number">${esc(L('เลขทะเบียน', 'Registration no.'))} ${esc(co.id)}</p></header>`);
  parts.push(aha({
    eyebrow: L('สถานประกอบการที่จด VAT', 'VAT establishments'),
    number: num(co.est),
    headline: esc(L(`แห่ง ใน ${num(co.p.length)} จังหวัด · สาขา ${num(co.br)} แห่ง`, `in ${num(co.p.length)} provinces · ${num(co.br)} branches`)),
    copy: where ? `${esc(L('สำนักงานใหญ่:', 'Head office:'))} <span${KEEP_TH}>${esc(where)}</span>` : esc(L('ไม่พบแถวสำนักงานใหญ่ในรายชื่อ', 'No head-office row in the list')),
    actions: si != null ? btn('open-unit', si, L('ดูพื้นที่สำนักงานใหญ่', 'Open the head-office area')) : '',
  }));
  parts.push(section(L('สถานประกอบการตามจังหวัด', 'Establishments by province'), barList(provs.slice(0, 12), {unit: L('แห่ง', 'establishments')}),
    provs.length > 12 ? esc(L(`แผนที่ระบายสีทั้ง ${num(provs.length)} จังหวัด`, `The map colours all ${num(provs.length)} provinces`)) : ''));
  const mine = c.buildings?.byCompany.get(co.id);
  if (mine?.length) parts.push(section(L('อาคารและสถานที่ที่จับคู่ที่อยู่จด VAT ได้', 'Buildings and places matched by registered address'),
    barList(mine.slice(0, 12).map(([b, n]) => ({id: b.id, name: buildingName(b), sub: kindWord(b.kind), value: n, lang: EN && !b.nameEn ? 'th' : '', action: 'open-building'})), {unit: L('แห่ง', 'establishments')})));
  parts.push(`<p class="hint">${esc(L('หนึ่งสถานประกอบการคือหนึ่งรหัสสาขาที่จด VAT เช่น ร้านสาขาหรือจุดบริการ ไม่ใช่จำนวนพนักงานหรือยอดขาย', 'One establishment is one VAT branch number, such as a shop or a service point; not staff or sales'))}</p>`);
  parts.push(actionBar({kind: 'company', name: co.n}));
  parts.push(`<p><button type="button" class="btn quiet" data-action="close-company">${esc(L('ปิดนิติบุคคลนี้', 'Close this juristic person'))}</button></p>`);
  parts.push(provenance());
  return parts.join('');
}

/* ---------- buildings and sites (0.2.0: 37_BUILDING_LINKS · 0.3.0: + 40_BUILDING_LINKS_R2) ---------- */
const DEMO_BASE = 'https://citymeter.pages.dev';
export const buildingName = b => (b ? (EN && b.nameEn ? b.nameEn : b.name) : '');
const KIND_WORDS = {
  shopping: ['ศูนย์การค้า', 'Shopping center'], office: ['อาคารสำนักงาน', 'Office building'], hospital: ['โรงพยาบาล', 'Hospital'],
  hotel: ['ที่พัก', 'Hotel'], estate: ['นิคมอุตสาหกรรม', 'Industrial estate'], factory: ['โรงงาน', 'Factory'],
  campus: ['มหาวิทยาลัย', 'University campus'], school: ['โรงเรียน', 'School'], government: ['หน่วยงานราชการ', 'Government office'],
};
const kindWord = k => L(...(KIND_WORDS[k] || ['อาคาร', 'Building']));
/** Where to see a venue in its own demo: the family's address `e=<item>:<key>` of that demo (scripts/build/venues.py). */
export function venueLink(v) {
  const demo = v.demo || (v.kind === 'office' ? 'office' : 'shoppingcenter');
  const item = v.item || (v.kind === 'office' ? 'office' : 'venue');
  return `${DEMO_BASE}/${demo}/?e=${item}:${encodeURIComponent(v.key || v.id)}${EN ? '&lang=en' : ''}`;
}
export function buildingProvenance() {
  return `<p class="provenance"><strong>${esc(L('ที่มา', 'Source'))}</strong> ${esc(L('research.TH.company แท็บ 37_BUILDING_LINKS (company-r1) และ 40_BUILDING_LINKS_R2 (company-r2)', 'research.TH.company tabs 37_BUILDING_LINKS (company-r1) and 40_BUILDING_LINKS_R2 (company-r2)'))} · ${esc(L('รายชื่อผู้ประกอบการจด VAT กรมสรรพากร จับคู่กับชุดข้อมูล CityMETER ของสถานที่นั้น (ศูนย์การค้า สำนักงาน โรงพยาบาล ที่พัก นิคม โรงงาน มหาวิทยาลัย โรงเรียน ราชการ) · อาคาร OpenStreetMap เป็นหลัก CityMETER Building V4 เฉพาะที่ OpenStreetMap ไม่มีอาคาร · ไซต์และแนวเขตจากชุดข้อมูลของสถานที่', 'Revenue Department VAT list matched to the CityMETER dataset of each place (shopping centers, offices, hospitals, hotels, industrial estates, factories, universities, schools, government offices) · buildings from OpenStreetMap first, CityMETER Building V4 only where OpenStreetMap has none · sites and outlines from each place’s dataset'))} · ${esc(L('ไฟล์ 13 พ.ย. 2569 · อาคารอ่านขณะแสดงผล', 'file of 13 Nov 2026 · buildings read as the map draws them'))} · ${esc(L('ที่อยู่จด VAT ในตำบลเดียวกับสถานที่', 'the registered VAT address, in the place’s subdistrict'))} · <button type="button" class="link-button" data-action="open-help" data-section="method">${esc(L('วิธีนับ', 'How it counts'))}</button></p>`;
}
/** Buildings of an area, most establishments first: one bar each, pressing it opens the building. */
export function buildingsSection(list, {limit = 8} = {}) {
  if (!list?.length) return '';
  const items = list.slice(0, limit).map(b => ({id: b.id, name: buildingName(b), sub: kindWord(b.kind), value: b.est, lang: EN && !b.nameEn ? 'th' : '', action: 'open-building'}));
  return section(L('อาคารและสถานที่ที่มีสถานประกอบการจด VAT มากที่สุด', 'Buildings and places with the most VAT establishments'), barList(items, {unit: L('แห่ง', 'establishments')}),
    esc(L(`จับคู่ที่อยู่จด VAT กับชื่ออาคารหรือสถานที่และเลขที่ได้ ${num(list.length)} แห่งในพื้นที่นี้ · อย่างน้อยเท่านี้ ไม่ใช่ทุกบริษัทในอาคาร`, `${num(list.length)} buildings and places here matched by registered address · at least these, not every company in a building`)));
}
export function renderBuilding(c, b) {
  const {index} = c;
  if (!b) return `<p class="hint">${esc(L('กำลังโหลดอาคาร…', 'Loading the building…'))}</p>`;
  const ui = index.byCode.get(b.s);
  const d = ui != null ? index.districtByCode.get(index.units.d[ui]) : null, p = ui != null ? index.provinceById.get(index.units.p[ui]) : null;
  const where = [ui != null ? unitName(index, ui, {word: true}) : '', d ? districtName(d, {word: true}) : '', p ? provinceName(p) : ''].filter(Boolean).join(' · ');
  const kinds = [...new Set(b.venues.map(v => v.kind))].map(kindWord).join(L(' และ', ' and '));
  // A place of several buildings (its demo's research site) or an outline (an estate, a campus) reads as a place.
  const place = Boolean(b.site || b.area);
  const sc = c.scene || {};
  const all = c.buildings?.list || [];
  const rank = 1 + all.filter(x => x.est > b.est).length;
  const parts = [];
  parts.push(`<header class="li-head"><p class="eyebrow">${esc(kinds)}${where ? ` · <span${EN ? KEEP_TH : ''}>${esc(where)}</span>` : ''}</p><h2${nameAttr(b.nameEn)}>${esc(buildingName(b))}</h2></header>`);
  parts.push(aha({
    eyebrow: place ? L('สถานประกอบการที่จด VAT ด้วยที่อยู่ในสถานที่นี้', 'VAT establishments registered in this place') : L('สถานประกอบการที่จด VAT ด้วยที่อยู่อาคารนี้', 'VAT establishments registered at this building'),
    number: num(b.est),
    headline: esc(L(`แห่ง · มากเป็นอันดับ ${num(rank)} จาก ${num(all.length)} อาคารและสถานที่ที่จับคู่ได้`, `establishments · number ${num(rank)} of the ${num(all.length)} matched buildings and places`)),
    copy: esc(L(`สำนักงานใหญ่ ${num(b.hq)} · สาขา ${num(b.br)} · นิติบุคคล ${num(b.ent)} ราย`, `${num(b.hq)} head offices · ${num(b.br)} branches · ${num(b.ent)} juristic persons`)),
  }));
  parts.push(tiles([
    {value: num(b.hq), label: L('สำนักงานใหญ่', 'Head offices')},
    {value: num(b.br), label: L('สาขา', 'Branches')},
    {value: num(b.ent), label: L('นิติบุคคล', 'Juristic persons')},
    sc.heightM > 0 ? {value: num(Math.round(sc.heightM)), label: place ? L('ม. อาคารที่สูงที่สุด', 'm tallest building') : L('ม. ความสูงอาคาร', 'm building height'), sub: sc.heightFrom === 'cm' ? 'CityMETER Building V4' : sc.heightFrom === 'osm-cm' ? L('ความสูงประมาณจากแบบจำลองของ CityMETER Building V4', 'height estimated by the CityMETER Building V4 model') : 'OpenStreetMap'} : null,
  ]));
  parts.push(`<p class="hint co-scope">${esc(place ? L('นับเฉพาะสถานประกอบการที่ที่อยู่จด VAT จับคู่กับสถานที่นี้ได้ (ความเชื่อมั่นสูง) จึงเป็นอย่างน้อย ไม่ใช่ทุกบริษัทในสถานที่', 'Only establishments whose registered VAT address matches this place (high confidence): at least these, not every company there') : L('นับเฉพาะสถานประกอบการที่ที่อยู่จด VAT จับคู่กับอาคารนี้ได้ (ความเชื่อมั่นสูง) จึงเป็นอย่างน้อย ไม่ใช่ทุกบริษัทในอาคาร', 'Only establishments whose registered VAT address matches this building (high confidence): at least these, not every company in the building'))}</p>`);
  const venues = b.venues.map(v => `<li><a class="text-link" href="${esc(venueLink(v))}"${nameAttr(v.nameEn)}>${esc(EN && v.nameEn ? v.nameEn : v.name)}</a> <span class="hint">${esc(kindWord(v.kind))} · ${esc(L(`${num(v.n)} แห่ง`, `${num(v.n)} establishments`))}</span></li>`).join('');
  parts.push(section(place ? L('ดูสถานที่นี้ในชุดข้อมูลของมัน', 'See this place in its own dataset') : L('ดูอาคารนี้ในชุดข้อมูลของมัน', 'See this building in its own dataset'), `<ul class="co-venues">${venues}</ul>`));
  const names = c.buildings?.names || [];
  const row = ([t, br, k]) => {
    const co = c.companiesById?.get(t);
    const label = `<span${KEEP_TH}>${esc(names[k] || t)}</span>`;
    const what = br === '00000' ? L('สำนักงานใหญ่', 'Head office') : L(`สาขา ${br}`, `Branch ${br}`);
    return `<li>${co ? `<button type="button" class="link-button" data-action="open-company" data-id="${esc(t)}">${label}</button>` : label} <span class="hint data-number">${esc(what)}</span></li>`;
  };
  const first = b.links.slice(0, 30), rest = b.links.slice(30);
  parts.push(section(L('ผู้จด VAT ที่อยู่นี้', 'VAT registrants here'),
    `<ul class="co-tenants">${first.map(row).join('')}</ul>${rest.length ? `<details class="co-more"><summary>${esc(L(`ดูอีก ${num(rest.length)} แห่ง`, `${num(rest.length)} more`))}</summary><ul class="co-tenants">${rest.map(row).join('')}</ul></details>` : ''}`,
    esc(L('เรียงสำนักงานใหญ่ก่อน แล้วตามชื่อ · กดชื่อที่มีสาขาตั้งแต่ 10 แห่งเพื่อเปิดทั้งเครือ', 'Head offices first, then by name · press a name with 10 or more establishments to open it'))));
  // How the map draws it (0.4.0): the family's massing round the place (js/app.js#targetOf). A dataset's own source
  // text stays as written (Thai on the English page, lang="th", as the family keeps data names — 0.4.2).
  const kw = kindWord(b.kind), kwIn = EN ? kw.toLowerCase() : kw, n = num(sc.n || 0);
  const dataText = x => (EN && /[\u0E00-\u0E7F]/.test(x) ? `<span lang="th" translate="no">${esc(x)}</span>` : esc(x));
  const src = (x, on) => (x ? ` (${dataText(x)}${on ? esc(L(` · ตรวจ ${on}`, ` · checked ${on}`)) : ''})` : '');
  const basis = {
    site: esc(L(`อาคาร ${n} หลังของไซต์ตามชุดข้อมูล${kw}`, `The ${n} buildings of the site in the ${kwIn} dataset`)) + src(b.site?.source, b.site?.on) + esc(L(' สีเดียวกันทั้งไซต์', ', in one colour')),
    area: esc(L(`อาคาร ${n} หลังในแนวเขตของ${kw}จากชุดข้อมูลของมัน`, `The ${n} buildings inside the ${kwIn}’s outline in its dataset`)) + src(b.area?.source) + esc(L(' · เส้นประคือแนวเขต', ' · the dashed line is the outline')),
    point: esc(L('อาคารที่จุดของสถานที่ตกอยู่ ทุกส่วนของอาคาร จาก OpenStreetMap เป็นหลัก และ CityMETER Building V4 เฉพาะที่ OpenStreetMap ไม่มีอาคาร', 'The building the venue’s point falls in, every piece of it, from OpenStreetMap first and CityMETER Building V4 only where OpenStreetMap has no building')),
    near: esc(L(`จุดของสถานที่ไม่ตกในอาคารใด จึงเน้นอาคารที่ใกล้หมุดที่สุด${sc.distanceM ? ` (${num(Math.round(sc.distanceM))} ม.)` : ''}`, `The venue’s point falls in no building, so the map shows the building nearest the pin${sc.distanceM ? ` (${num(Math.round(sc.distanceM))} m)` : ''}`)),
    none: esc(L('ยังไม่พบอาคารรอบจุดนี้ในข้อมูลอาคาร จึงแสดงเป็นหมุด', 'No building round this point in the building data yet, so the map shows a pin')),
    loading: esc(L('กำลังวาดอาคารรอบสถานที่…', 'Drawing the buildings round the place…')),
  }[sc.how || 'loading'] || '';
  if (basis) parts.push(`<p class="hint">${basis}</p>`);
  parts.push(actionBar({kind: 'building', name: buildingName(b), place: d ? districtName(d, {word: true}) : '', province: p ? provinceName(p) : '', point: {lat: b.lat, lon: b.lon}}));
  parts.push(`<p><button type="button" class="btn quiet" data-action="close-building">${esc(place ? L('ปิดสถานที่นี้', 'Close this place') : L('ปิดอาคารนี้', 'Close this building'))}</button></p>`);
  parts.push(buildingProvenance());
  return parts.join('');
}

/* ---------- every establishment of an area, the search's juristic person, founding years (0.4.8, data/lists) ---------- */
const FOUNDED_NOTE = () => L('ปีจากเลขทะเบียนนิติบุคคล 13 หลัก: หลักที่ 5–7 คือปี พ.ศ. ที่จดทะเบียน (ตรงกับวันจดตั้งของกรมพัฒนาธุรกิจการค้า 200,292 จาก 200,293 รายที่ตรวจได้) · นับเฉพาะที่ยังจด VAT ณ ไฟล์ 13 พ.ย. 2569 จึงไม่ใช่จำนวนที่ตั้งใหม่ในแต่ละปี · บริษัทที่แปรสภาพเป็นมหาชนนับปีที่ได้เลขใหม่',
  'Year from the 13-digit registration number: digits 5–7 are the Buddhist-era year of registration (equal to the Department of Business Development’s founding date for 200,292 of the 200,293 it could be checked against) · only those still registered for VAT in the file of 13 Nov 2026, so not the number founded each year · a company that became a public company counts from its new number');
export const vatDay = n => { const p = dateParts(n); if (!p) return ''; return EN ? new Date(Date.UTC(p.y, p.m - 1, p.d)).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'}) : `${p.d} ${TH_MONTHS[p.m - 1]} ${p.y + 543}`; };
const closedMonth = ym => monthLabel(`${Math.floor(ym / 100)}-${String(ym % 100).padStart(2, '0')}`);

/** Head offices by founding year (national or a province: data/lists/meta.json `founded`). */
export function foundedBlock(founded, key) {
  const rec = key ? founded?.byProvince?.[key] : founded?.national;
  if (!rec || !founded.years?.length) return '';
  const years = founded.years;
  const chart = stackedYears({years, a: rec.hq, aLabel: L('สำนักงานใหญ่', 'head offices'),
    aria: L(`สำนักงานใหญ่ที่ยังจด VAT ตามปีที่จดทะเบียนจัดตั้ง ${yearLabel(years[0])}–${yearLabel(years[years.length - 1])}`, `Head offices still registered for VAT by the year they were founded, ${years[0]}–${years[years.length - 1]}`)});
  const extra = [rec.before ? L(`ก่อน ${yearLabel(years[0])}: ${num(rec.before)} แห่ง`, `before ${years[0]}: ${num(rec.before)}`) : '', rec.unknown ? L(`เลขแบบอื่นที่อ่านปีไม่ได้ (เช่น เลขของกรมสรรพากรสำหรับบริษัทต่างประเทศ): ${num(rec.unknown)} แห่ง`, `a number of another pattern, no year (such as a Revenue Department number of a foreign company): ${num(rec.unknown)}`) : ''].filter(Boolean).join(' · ');
  return section(L('สำนักงานใหญ่ตามปีที่จดทะเบียนจัดตั้ง', 'Head offices by the year they were founded'),
    `<div class="co-legend"><span><i class="ts-a-key"></i>${esc(L('สำนักงานใหญ่ที่ยังจด VAT', 'Head offices still registered for VAT'))}</span></div>${chart}${extra ? `<p class="co-figures">${esc(extra)}</p>` : ''}`,
    esc(FOUNDED_NOTE()));
}

/** The place in the panel where the area's list arrives (js/app.js fills `.co-area-body` once its bundle is in). */
export function areaListsShell() {
  return `<section class="section co-area" id="co-area"><div class="section-heading"><h3>${esc(L('รายชื่อนิติบุคคลทั้งหมดในพื้นที่นี้', 'Every juristic person in this area'))}</h3></div><div class="co-area-body" aria-live="polite"><p class="hint">${esc(L('กำลังโหลดรายชื่อ…', 'Loading the list…'))}</p></div></section>`;
}

/** “ตำบล X · อำเภอ Y · จังหวัด Z” of an area code (6, 4 or 2 digits). */
export function areaWhere(index, code) {
  const s = String(Math.abs(code));
  if (s.length === 6) {
    const i = index.byCode.get(s);
    if (i == null) return '';
    return [unitName(index, i, {word: true}), districtName(index.districtByCode.get(index.units.d[i]), {word: true}), provinceName(index.provinceById.get(index.units.p[i]))].filter(Boolean).join(' · ');
  }
  if (s.length === 4) { const d = index.districtByCode.get(s); return d ? `${districtName(d, {word: true})} · ${provinceName(index.provinceById.get(d.p))}` : ''; }
  const p = index.provinceByCode.get(s.padStart(2, '0')) || index.provinceByCode.get(s);
  return p ? provinceName(p) : '';
}
const areaAction = (index, code) => {
  const s = String(Math.abs(code));
  if (s.length === 6 && index.byCode.has(s)) return ['open-unit', index.byCode.get(s)];
  if (s.length === 4 && index.districtByCode.has(s)) return ['open-district', s];
  const p = index.provinceByCode.get(s.padStart(2, '0')) || index.provinceByCode.get(s);
  return p ? ['open-province', p.id] : null;
};

/** One row of an area list: the name, head office or branch, founding year, VAT date, the RD building, DBD's dissolution. */
function listRow(c, r, {showArea = false, focusId = ''} = {}) {
  const what = r.br === 0 ? L('สำนักงานใหญ่', 'Head office') : L(`สาขา ${String(r.br).padStart(5, '0')}`, `Branch ${String(r.br).padStart(5, '0')}`);
  const parts = [esc(what)];
  if (r.founded) parts.push(esc(L(`จดตั้ง ${r.founded + 543}`, `founded ${r.founded}`)));
  if (r.vat) parts.push(esc(L(`จด VAT ${vatDay(r.vat)}`, `VAT from ${vatDay(r.vat)}`)));
  if (showArea) { const s = String(r.area); parts.push(s.length === 6 ? `<span${EN ? KEEP_TH : ''}>${esc(unitName(c.index, c.index.byCode.get(s), {word: true}))}</span>` : esc(L(`ไม่ทราบ${s.startsWith('10') ? 'แขวง' : 'ตำบล'}`, 'subdistrict not named'))); }
  if (r.building) parts.push(`<span${KEEP_TH}>${esc(r.building)}</span>`);
  const badge = r.closed ? ` <span class="co-badge">${esc(L(`กรมพัฒนาธุรกิจการค้าบันทึกจดเลิก ${closedMonth(r.closed)}`, `DBD recorded a dissolution, ${closedMonth(r.closed)}`))}</span>` : '';
  return `<li class="co-row${r.id === focusId ? ' is-focus' : ''}"><button type="button" class="co-row-btn" data-action="focus-entity" data-id="${esc(r.id)}"><span class="co-row-name"${KEEP_TH}>${esc(r.name)}</span><span class="co-row-meta">${parts.join(' · ')}${badge}</span></button></li>`;
}
export function listRows(c, rows, opts) { return rows.map(r => listRow(c, r, opts)).join(''); }

/**
 * DBD registrations and dissolutions of the open district (by month) or subdistrict (by year), 0.5.0 (js/lists.js#areaEvents).
 * Owner 2026-12-13 21:05, VERBATIM: “นิติบุคคลสามารถแสดง timeseries ตามปีที่จดทะเบียนจัดตั้ง หรือ เลิกกิจการได้ด้วยมั้ย …”.
 */
export function eventsBlock(ev, key) {
  const head = `<h4 class="co-area-h">${esc(L('นิติบุคคลจดตั้งใหม่และจดเลิกในพื้นที่นี้', 'Juristic persons registered and dissolved here'))}</h4>`;
  if (!ev) return '';
  if (ev.failed) return `${head}<p class="hint">${esc(L('โหลดข้อมูลจดตั้งและจดเลิกไม่สำเร็จ รายชื่อด้านล่างยังใช้ได้', 'The registrations and dissolutions did not load; the list below still works'))}</p>`;
  const bkk = String(key).startsWith('10');
  const dWord = L(bkk ? 'เขต' : 'อำเภอ', 'district'), sWord = L(bkk ? 'แขวง' : 'ตำบล', 'subdistrict');
  const upLabel = L('จดตั้งใหม่', 'registered'), downLabel = L('จดเลิก', 'dissolved');
  const legend = `<div class="co-legend"><span><i class="ts-up-key"></i>${esc(L('จดตั้งใหม่', 'Registered'))}</span><span><i class="ts-down-key"></i>${esc(L('จดเลิก', 'Dissolved'))}</span></div>`;
  // a percentage of a small base misleads (1 against 2 is −50%): shown only when the earlier count is 20 or more
  const delta = (a, b) => (b >= 20 ? (() => { const ch = (a - b) / b * 100; return ` <span class="co-delta ${ch >= 0 ? 'is-up' : 'is-down'} data-number">${esc(`${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}%`)}</span>`; })() : '');
  const notes = [L('ทุกนิติบุคคลที่จดทะเบียนตั้งหรือจดเลิกกับกรมพัฒนาธุรกิจการค้า ไม่เฉพาะที่จด VAT', 'Every juristic person registered or dissolved at the Department of Business Development, not only VAT registrants'),
    L(`ไฟล์รายการรายเดือน ${monthLabel(ev.kind === 'month' ? ev.labels[0] : `${ev.labels[0]}-01`)}–${monthLabel(ev.last)} ตาม${ev.kind === 'month' ? dWord : sWord}ที่ตั้งสำนักงานใหญ่ที่เขียนในไฟล์ จับคู่ชื่อกับรหัสพื้นที่`,
      `monthly event files, ${monthLabel(ev.kind === 'month' ? ev.labels[0] : `${ev.labels[0]}-01`)} to ${monthLabel(ev.last)}, by the head-office ${ev.kind === 'month' ? 'district' : 'subdistrict'} written in the file, matched by name to the area codes`)];
  let chart, figures = '';
  if (ev.kind === 'month') {
    chart = birthsDeaths({months: ev.labels, up: ev.up, down: ev.down, upLabel, downLabel, height: 120, gapLabel: L('นับไม่ครบ จึงเว้นว่าง', 'not fully counted, left blank')});
    const u = lastWindow(ev.up, 12), d = lastWindow(ev.down, 12);
    const fig = (w, th, en, extra = '') => (w.sum == null ? '' : `<span><strong class="data-number">${esc(num(w.sum))}</strong> ${esc(L(`${th} 12 เดือนถึง ${monthLabel(ev.labels[w.end])}`, `${en} in the 12 months to ${monthLabel(ev.labels[w.end])}`))}${extra}</span>`);
    figures = `${fig(u, 'จดตั้งใหม่', 'registered', u.sum != null ? delta(u.sum, u.prev) : '')}${fig(d, 'จดเลิก', 'dissolved')}`;
    for (const g of ev.gaps) notes.push(L(`${monthLabel(g.month)} รายการ${g.event === 'registration' ? 'จดตั้ง' : 'จดเลิก'} ${num(g.rows)} รายการทั่วประเทศอ่านเลขทะเบียนไม่ได้ จึงเว้นว่าง`, `${monthLabel(g.month)}: ${num(g.rows)} ${g.event === 'registration' ? 'registration' : 'dissolution'} rows nationwide have a number that could not be read, so it is left blank`));
    if (ev.notMatched) { const n = ev.notMatched.registration + ev.notMatched.dissolution; if (n) notes.push(L(`จังหวัดนี้มี ${num(n)} รายการที่ระบุ${dWord}ไม่ได้ อยู่ในยอดจังหวัดเท่านั้น`, `${num(n)} events in this province name no district and are in the province total only`)); }
    if (u.sum != null && u.prev >= 20) notes.push(L('% เทียบ 12 เดือนก่อนหน้า', '% against the 12 months before'));
  } else {
    const partial = ev.partial ? L(`ม.ค.–${monthLabel(ev.partial)}`, `to ${monthLabel(ev.partial)}`) : '';
    chart = birthsDeathsYears({years: ev.labels, up: ev.up, down: ev.down, upLabel, downLabel, partial});
    const iFull = ev.labels.length - (ev.partial ? 2 : 1);
    if (iFull >= 0) {
      const y = yearLabel(ev.labels[iFull]);
      figures = `<span><strong class="data-number">${esc(num(ev.up[iFull]))}</strong> ${esc(L(`จดตั้งใหม่ปี ${y}`, `registered in ${y}`))}${iFull > 0 ? delta(ev.up[iFull], ev.up[iFull - 1]) : ''}</span><span><strong class="data-number">${esc(num(ev.down[iFull]))}</strong> ${esc(L(`จดเลิกปี ${y}`, `dissolved in ${y}`))}</span>`;
      if (iFull > 0 && ev.up[iFull - 1] >= 20) notes.push(L(`% เทียบปี ${yearLabel(ev.labels[iFull - 1])}`, `% against ${yearLabel(ev.labels[iFull - 1])}`));
    }
    if (ev.partial) {
      const g = ev.gaps.filter(x => x.month.startsWith(ev.partial.slice(0, 4)));
      notes.push(L(`* ปี ${yearLabel(ev.partial.slice(0, 4))} นับถึง ${monthLabel(ev.partial)}${g.length ? ` และ${g.map(x => `รายการ${x.event === 'registration' ? 'จดตั้ง' : 'จดเลิก'}ของ ${monthLabel(x.month)} ${num(x.rows)} รายการทั่วประเทศอ่านเลขไม่ได้ จึงนับได้อย่างน้อยเท่าที่แสดง`).join(' ')}` : ''}`,
        `* ${yearLabel(ev.partial.slice(0, 4))} runs to ${monthLabel(ev.partial)}${g.length ? `; ${g.map(x => `${num(x.rows)} ${x.event === 'registration' ? 'registration' : 'dissolution'} rows of ${monthLabel(x.month)} nationwide could not be read, so it shows at least that many`).join('; ')}` : ''}`));
    }
    if (ev.notMatched) { const n = ev.notMatched.registration + ev.notMatched.dissolution; if (n) notes.push(L(`${dWord}นี้มี ${num(n)} รายการที่ระบุ${sWord}ไม่ได้ อยู่ในยอด${dWord}เท่านั้น`, `${num(n)} events in this district name no subdistrict and are in the district total only`)); }
  }
  return `${head}${legend}${chart}${figures ? `<p class="co-figures">${figures}</p>` : ''}<p class="hint">${esc(notes.join(' · '))}</p>`;
}

/** TSIC 2552 sections, short names (the first 2 digits of the 5-digit objective code); X: no usable code. */
export const TSIC = {
  A: ['เกษตร ป่าไม้ และประมง', 'Agriculture, forestry and fishing'], B: ['เหมืองแร่และเหมืองหิน', 'Mining and quarrying'],
  C: ['การผลิต', 'Manufacturing'], D: ['ไฟฟ้า ก๊าซ ไอน้ำ และปรับอากาศ', 'Electricity, gas, steam and air conditioning'],
  E: ['น้ำประปา น้ำเสีย และของเสีย', 'Water supply, sewerage and waste'], F: ['ก่อสร้าง', 'Construction'],
  G: ['ขายส่ง ขายปลีก และซ่อมยานยนต์', 'Wholesale, retail and vehicle repair'], H: ['ขนส่งและคลังสินค้า', 'Transport and storage'],
  I: ['ที่พักและบริการอาหาร', 'Accommodation and food service'], J: ['ข้อมูลข่าวสารและการสื่อสาร', 'Information and communication'],
  K: ['การเงินและการประกันภัย', 'Finance and insurance'], L: ['อสังหาริมทรัพย์', 'Real estate'],
  M: ['วิชาชีพ วิทยาศาสตร์ และวิชาการ', 'Professional, scientific and technical'], N: ['บริหารและบริการสนับสนุน', 'Administrative and support services'],
  O: ['บริหารราชการและป้องกันประเทศ', 'Public administration and defence'], P: ['การศึกษา', 'Education'],
  Q: ['สุขภาพและสังคมสงเคราะห์', 'Health and social work'], R: ['ศิลปะ บันเทิง และนันทนาการ', 'Arts, entertainment and recreation'],
  S: ['บริการด้านอื่น ๆ', 'Other services'], T: ['การจ้างงานในครัวเรือน', 'Households as employers'],
  U: ['องค์การระหว่างประเทศ', 'Extraterritorial organisations'], X: ['ระบุหมวดไม่ได้', 'No industry code'],
};
const millionBaht = k => num(k / 1000, k < 100000 ? 1 : 0);

/** Industries of the registrations and dissolutions of one year (0.5.1): year buttons, a table of the sections (the 8 with
 * the most registrations, the rest together, those without a code apart) and the registered capital of the year. */
export function industryBlock(ind, ui = {}) {
  const head = `<h4 class="co-area-h">${esc(L('ประเภทธุรกิจที่จดตั้งใหม่และจดเลิก', 'Industries of the registrations and dissolutions'))}</h4>`;
  if (!ind) return '';
  if (ind.failed) return `${head}<p class="hint">${esc(L('โหลดประเภทธุรกิจไม่สำเร็จ ส่วนอื่นยังใช้ได้', 'The industries did not load; the rest still works'))}</p>`;
  const n = ind.years.length;
  if (!n) return '';
  const sel = ind.years.includes(Number(ui.indYear)) ? Number(ui.indYear) : ind.years[n - 1];
  const j = ind.years.indexOf(sel);
  const partialYear = ind.partial ? Number(ind.partial.slice(0, 4)) : 0;
  const star = y => (y === partialYear ? '*' : '');
  const yl = y => `${yearLabel(y)}${star(y)}`;
  const buttons = ind.years.map(y => `<button type="button" class="co-tab" data-action="ind-year" data-id="${y}" aria-pressed="${y === sel}">${esc(yl(y))}</button>`).join('');
  const all = ind.rows.map(r => ({s: r.s, reg: r.reg[j] || 0, diss: r.diss[j] || 0})).filter(r => r.reg || r.diss);
  const known = all.filter(r => r.s !== 'X').sort((a, b) => b.reg - a.reg || b.diss - a.diss || a.s.localeCompare(b.s));
  const noCode = all.find(r => r.s === 'X');
  const top = known.slice(0, 8), rest = known.slice(8);
  const totReg = all.reduce((t, r) => t + r.reg, 0), totDiss = all.reduce((t, r) => t + r.diss, 0);
  const max = Math.max(1, ...all.map(r => Math.max(r.reg, r.diss)));
  const bar = (v, cls) => `<span class="co-ind-bar ${cls}" style="width:${(v / max * 100).toFixed(1)}%"></span>`;
  const row = (label, reg, diss, extra = '') => `<tr${extra}><th scope="row"><span class="co-ind-name">${esc(label)}</span><span class="co-ind-bars" aria-hidden="true">${bar(reg, 'ts-up')}${bar(diss, 'ts-down')}</span></th><td class="num data-number">${esc(num(reg))}</td><td class="num data-number">${esc(num(diss))}</td></tr>`;
  const rowsHtml = top.map(r => row(L(TSIC[r.s][0], TSIC[r.s][1]), r.reg, r.diss));
  if (rest.length) rowsHtml.push(row(L(`อื่น ๆ ${num(rest.length)} หมวด`, `${num(rest.length)} other sections`), rest.reduce((t, r) => t + r.reg, 0), rest.reduce((t, r) => t + r.diss, 0), ' class="co-ind-rest"'));
  if (noCode) rowsHtml.push(row(L(TSIC.X[0], TSIC.X[1]), noCode.reg, noCode.diss, ' class="co-ind-rest"'));
  const notes = [L('หมวดใหญ่ TSIC 2552 จากรหัสวัตถุประสงค์ 5 หลักในไฟล์รายเดือนของกรมพัฒนาธุรกิจการค้า (รหัสที่เหลือ 4 หลักเติมเลข 0 ข้างหน้า)', 'TSIC 2552 sections from the 5-digit objective code in the DBD monthly files (a code left with 4 digits gets its leading 0 back)'),
    L('ทุนจดทะเบียนตามที่จดในไฟล์ ไม่ใช่เงินลงทุนจริง', 'capital as registered in the file, not money invested')];
  if (sel === partialYear) {
    const g = ind.gaps.filter(x => x.month.startsWith(String(sel)));
    notes.push(L(`* ปี ${yearLabel(sel)} นับถึง ${monthLabel(ind.partial)}${g.length ? ` และ${g.map(x => `รายการ${x.event === 'registration' ? 'จดตั้ง' : 'จดเลิก'}ของ ${monthLabel(x.month)} ${num(x.rows)} รายการทั่วประเทศอ่านเลขไม่ได้ จึงนับได้อย่างน้อยเท่าที่แสดง`).join(' ')}` : ''}`,
      `* ${sel} runs to ${monthLabel(ind.partial)}${g.length ? `; ${g.map(x => `${num(x.rows)} ${x.event === 'registration' ? 'registration' : 'dissolution'} rows of ${monthLabel(x.month)} nationwide could not be read, so it shows at least that many`).join('; ')}` : ''}`));
  }
  const capLine = ind.cap ? `<p class="co-figures"><span><strong class="data-number">${esc(millionBaht(ind.cap.reg[j]))}</strong> ${esc(L(`ล้านบาท ทุนจดทะเบียนรวมของรายที่จดตั้งใหม่ปี ${yl(sel)}`, `million baht: registered capital of those registered in ${yl(sel)}`))}</span><span><strong class="data-number">${esc(millionBaht(ind.cap.diss[j]))}</strong> ${esc(L('ล้านบาท ของรายที่จดเลิก', 'million baht: of those dissolved'))}</span></p>` : '';
  const table = all.length ? `<table class="co-ind"><caption class="sr-only">${esc(L(`นิติบุคคลที่จดตั้งใหม่และจดเลิกปี ${yl(sel)} แยกตามหมวดธุรกิจ`, `Juristic persons registered and dissolved in ${yl(sel)} by industry`))}</caption>
<thead><tr><th scope="col">${esc(L('หมวดธุรกิจ', 'Industry'))}</th><th scope="col" class="num">${esc(L('จดตั้งใหม่', 'Registered'))}</th><th scope="col" class="num">${esc(L('จดเลิก', 'Dissolved'))}</th></tr></thead>
<tbody>${rowsHtml.join('')}</tbody>
<tfoot><tr><th scope="row">${esc(L('รวม', 'Total'))}</th><td class="num data-number">${esc(num(totReg))}</td><td class="num data-number">${esc(num(totDiss))}</td></tr></tfoot></table>`
    : `<p class="hint">${esc(L(`ไฟล์ของกรมพัฒนาธุรกิจการค้าไม่มีการจดตั้งหรือจดเลิกในพื้นที่นี้ปี ${yl(sel)}`, `The DBD files have no registration or dissolution here in ${yl(sel)}`))}</p>`;
  return `${head}<div class="co-tabs co-year-tabs" role="group" aria-label="${esc(L('เลือกปีของประเภทธุรกิจ', 'Choose the year of the industries'))}">${buttons}</div>${table}${capLine}<p class="hint">${esc(notes.join(' · '))}</p>`;
}

/**
 * The area's series, tabs, filter, order and the first rows (model: js/app.js#areaModel). The series follow the family
 * of measures on view (0.6.0): with the registrations and dissolutions, a subdistrict's years and the industries of the
 * year (a district's months are read in the trend section above its list, js/panel-trend.js); with the counts, the VAT
 * years and the founding years. Without the page's trend file the counts keep the registrations too, as 0.5.x did.
 */
export function areaListsBody(c, m) {
  const {series: s, view, ui, district} = m;
  const parts = [];
  const trendFamily = c.family === 'trend';
  const events = !trendFamily && c.trend ? '' : `${district && c.trend ? '' : eventsBlock(m.events, m.key || '')}${industryBlock(m.industry, ui)}`;
  if (trendFamily) { if (events) parts.push(`<div class="co-area-series">${events}</div>`); }
  else parts.push(`<div class="co-area-series">${events}<h4 class="co-area-h">${esc(L('สำนักงานใหญ่และสาขาตามปีที่เริ่มจด VAT', 'Head offices and branches by the year VAT began'))}</h4>
<div class="co-legend"><span><i class="ts-a-key"></i>${esc(L('สำนักงานใหญ่', 'Head offices'))}</span><span><i class="ts-b-key"></i>${esc(L('สาขา', 'Branches'))}</span></div>${stackedYears({years: s.vatYears, a: s.hq, b: s.br, aLabel: L('สำนักงานใหญ่', 'head offices'), bLabel: L('สาขา', 'branches')})}
<p class="hint">${esc(L('วันที่กรมสรรพากรอนุมัติการจด VAT ของแต่ละแห่งที่ยังอยู่ในรายชื่อ ไฟล์ 13 พ.ย. 2569 (ปี 2535 รวมที่จดตั้งแต่เริ่มใช้ VAT) · ไม่มีวันจดเลิก VAT ในไฟล์นี้', 'The day the Revenue Department approved each VAT registration still on the list, file of 13 Nov 2026 (1992 includes those registered when VAT began) · this file has no VAT deregistration dates'))}</p>
<h4 class="co-area-h">${esc(L('สำนักงานใหญ่ตามปีที่จดทะเบียนจัดตั้ง', 'Head offices by the year they were founded'))}</h4>
${stackedYears({years: s.foundedYears, a: s.founded, aLabel: L('สำนักงานใหญ่', 'head offices'), aria: L('สำนักงานใหญ่ในพื้นที่นี้ตามปีที่จดทะเบียนจัดตั้ง', 'Head offices here by the year they were founded')})}
<p class="hint">${esc([s.before ? L(`ก่อน 2523: ${num(s.before)} แห่ง`, `before 1980: ${num(s.before)}`) : '', s.unknown ? L(`อ่านปีจากเลขไม่ได้: ${num(s.unknown)} แห่ง`, `no year in the number: ${num(s.unknown)}`) : '', L('ปีจากหลักที่ 5–7 ของเลขทะเบียน · นับเฉพาะที่ยังจด VAT จึงไม่ใช่จำนวนที่ตั้งใหม่ในแต่ละปี', 'year from digits 5–7 of the registration number · only those still registered for VAT, so not the number founded each year')].filter(Boolean).join(' · '))}</p></div>`);
  const tab = (key, label, n) => `<button type="button" class="co-tab" data-action="list-tab" data-id="${key}" aria-pressed="${ui.tab === key}">${esc(label)} <span class="data-number">${esc(num(n))}</span></button>`;
  const tabs = [tab('hq', L('สำนักงานใหญ่', 'Head offices'), view.counts.hq), tab('br', L('สาขา', 'Branches'), view.counts.br), tab('all', L('ทั้งหมด', 'All'), view.counts.all)];
  if (view.counts.closed) tabs.push(tab('closed', L('จดเลิกกับกรมพัฒนาธุรกิจการค้าแล้ว', 'Dissolved at DBD'), view.counts.closed));
  parts.push(`<div class="co-list"><div class="co-tabs" role="group" aria-label="${esc(L('เลือกกลุ่มรายชื่อ', 'Choose the list'))}">${tabs.join('')}</div>
<div class="co-list-tools"><label class="co-list-filter"><span class="sr-only">${esc(L('กรองรายชื่อในพื้นที่นี้', 'Filter the list of this area'))}</span><input type="search" id="co-list-filter" autocomplete="off" placeholder="${esc(L('กรองชื่อ อาคาร หรือเลข 13 หลัก', 'Filter by name, building or number'))}" value="${esc(ui.filter)}"></label>
<label class="co-list-sort"><span class="sr-only">${esc(L('เรียงรายชื่อ', 'Order'))}</span><select id="co-list-sort">${[['name', L('ชื่อ ก–ฮ', 'Name')], ['founded', L('จดตั้งล่าสุด', 'Newest founded')], ['vat', L('จด VAT ล่าสุด', 'Newest VAT')]].map(([v, t]) => `<option value="${v}"${ui.sort === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label></div>
<div class="co-list-results">${listResults(c, view, ui, district)}</div></div>`);
  return parts.join('');
}

/** The count, the rows shown so far and the button for more (redrawn alone while the reader types a filter). */
export function listResults(c, view, ui, district) {
  const shown = view.rows.slice(0, ui.shown);
  const more = view.rows.length - shown.length;
  return `<p class="hint co-list-count" role="status">${esc(view.rows.length ? L(`แสดง ${num(shown.length)} จาก ${num(view.rows.length)} รายการ`, `Showing ${num(shown.length)} of ${num(view.rows.length)}`) : L('ไม่พบรายชื่อที่ตรงกับคำกรอง', 'Nothing matches the filter'))}</p>
<ol class="co-rows">${listRows(c, shown, {showArea: Boolean(district), focusId: ui.focusId})}</ol>
${more > 0 ? `<p><button type="button" class="btn quiet co-more-rows" data-action="list-more">${esc(L(`แสดงอีก ${num(Math.min(50, more))} รายการ`, `Show ${num(Math.min(50, more))} more`))}</button></p>` : ''}
<p class="hint">${esc(L('ทุกสถานประกอบการที่จด VAT ในพื้นที่นี้ (สำนักงานใหญ่และสาขา) ตามไฟล์กรมสรรพากร 13 พ.ย. 2569 · ชื่อตามที่จดทะเบียน · อาคารตามช่องอาคารในที่อยู่จด VAT · กดชื่อเพื่อดูสาขาอื่นของนิติบุคคลนั้น', 'Every VAT establishment here (head offices and branches) in the Revenue Department file of 13 Nov 2026 · names as registered · the building is the building field of the registered VAT address · press a name to see its other establishments'))}</p>`;
}

/** The juristic person opened from the search or a list (any of the 761,276; ten or more establishments open their national view). */
export function focusCard(c, ent, hq) {
  const {index} = c;
  if (!ent) return `<section class="section co-focus"><p class="hint">${esc(L('กำลังโหลดนิติบุคคล…', 'Loading the juristic person…'))}</p></section>`;
  const fi = formIndex(ent.f);
  const lines = [];
  const formEn = ['Limited company', 'Public limited company', 'Limited partnership', 'Registered ordinary partnership'][fi] || '';
  lines.push(`<p class="eyebrow">${esc(kindOf(fi))} · ${esc(FORMS[fi] ? L(FORMS[fi].th, formEn) : formOf(fi))}</p><h3 class="co-focus-name"${KEEP_TH}>${esc(ent.name)}</h3>`);
  lines.push(`<p class="hint data-number">${esc(L('เลขทะเบียน', 'Registration no.'))} ${esc(ent.id)}${ent.founded ? esc(L(` · จดทะเบียนปี ${ent.founded + 543} (จากเลขทะเบียน)`, ` · registered ${ent.founded} (from the number)`)) : ''}</p>`);
  const home = areaWhere(index, ent.area), act = areaAction(index, ent.area);
  lines.push(`<p>${esc(L(`สถานประกอบการที่จด VAT ${num(ent.est)} แห่ง`, `${num(ent.est)} VAT ${ent.est === 1 ? 'establishment' : 'establishments'}`))}${home ? ` · ${esc(ent.noHQ ? L('ไม่พบแถวสำนักงานใหญ่ แห่งแรกอยู่ที่', 'no head-office row; the first is in') : L('สำนักงานใหญ่:', 'head office:'))} ${act ? `<button type="button" class="link-button" data-action="${act[0]}" data-id="${esc(act[1])}"${EN ? KEEP_TH : ''}>${esc(home)}</button>` : `<span${EN ? KEEP_TH : ''}>${esc(home)}</span>`}` : ''}</p>`);
  if (hq) {
    const facts = [];
    if (hq.vat) facts.push(esc(L(`เริ่มจด VAT ${vatDay(hq.vat)}`, `VAT from ${vatDay(hq.vat)}`)));
    if (hq.building) facts.push(`${esc(L('อาคารในที่อยู่จด VAT:', 'building in the VAT address:'))} <span${KEEP_TH}>${esc(hq.building)}</span>`);
    if (facts.length) lines.push(`<p class="hint">${facts.join(' · ')}</p>`);
    if (hq.place) { const b = c.buildings?.byId.get(hq.place); lines.push(`<p><button type="button" class="btn quiet" data-action="open-building" data-id="${esc(hq.place)}">${esc(L('ดูอาคารบนแผนที่ 3 มิติ', 'See the building in 3D'))}${b ? ` · <span${nameAttr(b.nameEn)}>${esc(buildingName(b))}</span>` : ''}</button></p>`); }
    if (hq.closed) lines.push(`<p class="hint"><span class="co-badge">${esc(L(`กรมพัฒนาธุรกิจการค้าบันทึกจดเลิก ${closedMonth(hq.closed)}`, `DBD recorded a dissolution, ${closedMonth(hq.closed)}`))}</span> ${esc(L('แต่ยังอยู่ในรายชื่อ VAT ของไฟล์ 13 พ.ย. 2569', 'yet it is still on the VAT list of 13 Nov 2026'))}</p>`);
  }
  if (ent.branches.length) {
    const by = new Map();
    for (const a of ent.branches) by.set(a, (by.get(a) || 0) + 1);
    const items = [...by].map(([a, n]) => { const w = areaWhere(index, a), x = areaAction(index, a); return `<li>${x ? `<button type="button" class="link-button" data-action="${x[0]}" data-id="${esc(x[1])}"${EN ? KEEP_TH : ''}>${esc(w || String(a))}</button>` : esc(w || String(a))} <span class="hint data-number">${esc(L(`${num(n)} สาขา`, `${num(n)} ${n === 1 ? 'branch' : 'branches'}`))}</span></li>`; }).join('');
    lines.push(`<h4 class="co-area-h">${esc(L('สาขา', 'Branches'))}</h4><ul class="co-tenants">${items}</ul>`);
  }
  if (ent.est >= 10) lines.push(`<p><button type="button" class="btn" data-action="open-company" data-id="${esc(ent.id)}">${esc(L(`ดูสถานประกอบการทั้ง ${num(ent.est)} แห่งตามจังหวัด`, `See all ${num(ent.est)} establishments by province`))}</button></p>`);
  lines.push(actionBar({kind: 'company', name: ent.name}));
  lines.push(`<p><button type="button" class="btn quiet" data-action="close-focus">${esc(L('ปิดนิติบุคคลนี้', 'Close this juristic person'))}</button></p>`);
  return `<section class="section co-focus" aria-label="${esc(L('นิติบุคคลที่เลือก', 'The juristic person chosen'))}">${lines.join('')}</section>`;
}

/* ---------- table ---------- */
export function tableRows(c) {
  const {index, measure: m} = c;
  if (c.company) return c.company.p.map(([id, n]) => ({kind: 'P', id, name: provinceName(index.provinceById.get(id)), value: n}));
  if (c.level === 'country') return index.provinces.map(p => ({kind: 'P', id: p.id, name: provinceName(p), value: valueOf(m.key, p), hq: p.hq, br: p.br, est: p.est})).sort((a, b) => b.value - a.value);
  const list = c.level === 'province' ? (index.unitsByProvince.get(c.province) || []) : (index.unitsByDistrict.get(c.district) || index.unitsByDistrict.get(index.units.d[c.unit]) || []);
  return list.map(i => ({kind: 'S', id: i, name: unitName(index, i), en: index.units.en[i], sub: districtName(index.districtByCode.get(index.units.d[i])), value: unitValue(index, m.key, i), hq: index.units.hq[i], br: index.units.br[i], est: index.units.est[i]})).sort((a, b) => b.value - a.value);
}
export function renderTable(c, rows, {page = 0, size = 50} = {}) {
  return rows.slice(page * size, page * size + size).map((r, k) => {
    const rank = page * size + k + 1;
    const act = r.kind === 'P' ? 'open-province' : r.kind === 'D' ? 'open-district' : 'open-unit';
    // 0.6.0: a row of the trend family carries its own words (a signed percentage, or the two counts under a small base)
    return `<tr><td class="data-number">${num(rank)}</td><td><button type="button" class="link-button" data-action="${act}" data-id="${esc(r.id)}"${r.kind === 'P' ? '' : nameAttr(r.en)}>${esc(r.name)}</button>${r.sub ? `<span class="table-sub"${EN ? KEEP_TH : ''}>${esc(r.sub)}</span>` : ''}</td><td class="data-number">${r.text != null ? esc(r.text) : num(r.value)}</td></tr>`;
  }).join('');
}
