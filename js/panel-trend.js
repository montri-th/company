/**
 * CityMETER · Company — the panel of the trend family (0.6.0): where juristic persons are registered and dissolved more
 * or less than a year before. Pure HTML strings; js/app.js picks this module while a trend measure is on.
 *
 * The same reading at every level (js/trend-data.js, the shared module's 12 months against the 12 before, ±2 % is
 * ทรงตัว): the country and a province from the page's trend file, a district from its province's months. Order of a
 * view: the finding with its number → the groups เพิ่มขึ้น · ทรงตัว · ลดลง (press one to list its areas) → two tiles →
 * the months (the shared trend panel: a sentence and a badge a flow, the chart, the table) → the areas that changed
 * most → the way to the counts → one provenance line. A subdistrict has years only: its panel names its district's
 * reading and keeps its own yearly chart with the list.
 *
 * Words: an increase is never called good nor a decrease bad; a percentage is printed only from 20 in the 12 months
 * before (`PCT_MIN_BASE`) and only between two positive counts, otherwise the two counts stand alone; every count says
 * it is of every juristic person registered at the Department of Business Development, not only VAT registrants.
 */
import {esc, num} from './format.js';
import {L, isEnglish, TREND_PROVENANCE, TREND_SCOPE_NOTE, PROVENANCE} from './measures.js';
import {aha, tiles, section, provinceName, districtName, unitName, areaListsShell, nameAttr} from './panel.js';
import {pctText, periodLabel} from './shell/trend.js';
import {classOf, changePct, groupsOf, readingOver, PCT_MIN_BASE, PARTS, trendAt} from './trend-data.js';
import {trendBlock, lastLine, trendPeriod} from './trend-view.js';
import {actionBar} from './ask.js';

const EN = isEnglish();
const LANG_ID = EN ? 'en' : 'th';
const UNIT = L('ราย', '');
const ARROW = {up: '▲', down: '▼', flat: '◆'};
const WORD = {
  up: L('เพิ่มขึ้น', 'up'), flat: L('ทรงตัว', 'flat'), down: L('ลดลง', 'down'),
  small: L(`ฐานต่ำกว่า ${PCT_MIN_BASE} ราย`, `base under ${PCT_MIN_BASE}`), insufficient: L('ข้อมูลยังไม่พอ', 'not enough data'),
};
const SHORT = {new: L('จดใหม่', 'Registered'), dissolved: L('เลิก', 'Dissolved')};
const LONG = {new: L('จดทะเบียนใหม่', 'newly registered'), dissolved: L('จดทะเบียนเลิก', 'dissolved')};
const GROUP_ORDER = ['up', 'flat', 'down', 'small', 'insufficient'];

const withUnit = n => (UNIT ? `${num(n)} ${UNIT}` : num(n));
const signedCount = d => `${d > 0 ? '+' : d < 0 ? '−' : ''}${num(Math.abs(d))}`;
/** “+42.2%” between two positive counts, else the change in its own unit (“−19 ราย”); '' when nothing was read. */
export function changeText(r) {
  if (!r || r.state === 'insufficient') return '';
  return Number.isFinite(r.pct) ? pctText(r.pct) : (UNIT ? `${signedCount(r.delta)} ${UNIT}` : signedCount(r.delta));
}
/** The month a reading ends in: “พ.ย. 2569”. */
export const until = r => (r?.span ? periodLabel(r.span.latest[1], LANG_ID) : '');
const movement = r => `${num(r.base)} → ${num(r.latest)}`;
/** “1,913 ราย จาก 1,345 ราย (+42.2%)” — the two counts first, the percentage only where the rule allows one. */
export function figureText(r) {
  if (!r || r.state === 'insufficient') return WORD.insufficient;
  const pct = classOf(r) === 'small' || !Number.isFinite(r.pct) ? '' : ` (${pctText(r.pct)})`;
  return L(`${withUnit(r.latest)} จาก ${withUnit(r.base)}${pct}`, `${num(r.latest)} from ${num(r.base)}${pct}`);
}

/* ---------- the areas of a view and their readings ---------- */
/** [id, reading of the part] of the provinces. */
export const provinceEntries = (c, part) => c.index.provinces.map(p => [p.id, c.trend.areas.get(p.id)?.[part] || null]).filter(e => e[1]);
/** [code, reading of the part] of the districts of one province, or of every district; [] until the readings arrive. */
export function districtEntries(c, part, province = '') {
  const by = c.trend.districts?.by;
  if (!by) return [];
  const list = province ? c.index.districtsByProvince.get(province) || [] : c.index.districts;
  return list.map(d => [d.code, by.get(d.code)?.[part] || null]).filter(e => e[1]);
}
/** Ordered for a ranking of the change: by percentage where one is read, largest increase first; areas without one last. */
export function byChange(entries) {
  const pct = ([, r]) => changePct(r);
  return [...entries].sort((a, b) => {
    const x = pct(a), y = pct(b);
    if (x === null && y === null) return (b[1].latest ?? -1) - (a[1].latest ?? -1);
    if (x === null) return 1;
    if (y === null) return -1;
    return y - x;
  });
}
/** Rank (1 = the largest increase) of one area among those that carry a percentage; null when it carries none. */
function rankByChange(entries, id) {
  const ranked = byChange(entries).filter(e => changePct(e[1]) !== null);
  const k = ranked.findIndex(e => e[0] === id);
  return k < 0 ? null : {rank: k + 1, of: ranked.length};
}
/** The areas whose count rose and fell most, by the number of juristic persons (never a percentage of a small base). */
export function movers(entries, limit = 5) {
  const read = entries.filter(([, r]) => r.state !== 'insufficient');
  return {
    up: read.filter(([, r]) => r.delta > 0).sort((a, b) => b[1].delta - a[1].delta).slice(0, limit),
    down: read.filter(([, r]) => r.delta < 0).sort((a, b) => a[1].delta - b[1].delta).slice(0, limit),
  };
}

/* ---------- rows, groups ---------- */
const provinceTarget = c => id => { const p = c.index.provinceById.get(id); return {action: 'open-province', id, name: provinceName(p), en: p?.en || ''}; };
const districtTarget = (c, {withProvince = false} = {}) => code => {
  const d = c.index.districtByCode.get(code);
  return {action: 'open-district', id: code, name: districtName(d, {word: true}), en: d?.en, sub: withProvince ? provinceName(c.index.provinceById.get(d.p)) : ''};
};
/** One area as a row that opens it: its name, the two counts, the change with its arrow and its word for a reader of the screen. */
function moveRow(target, r) {
  const cls = classOf(r);
  const change = cls === 'small' ? `<span class="co-move-change is-small">${esc(L('ฐานน้อย', 'small base'))}</span>`
    : cls === 'insufficient' ? `<span class="co-move-change is-small">${esc(WORD.insufficient)}</span>`
      : `<span class="co-move-change data-number" data-trend="${cls}"><span class="co-move-arrow" aria-hidden="true">${ARROW[cls]}</span>${esc(changeText(r))}<span class="sr-only"> ${esc(WORD[cls])}</span></span>`;
  const counts = cls === 'insufficient' ? '' : `<span class="co-move-counts data-number">${esc(movement(r))}</span>`;
  return `<li><button type="button" class="co-move" data-action="${target.action}" data-id="${esc(target.id)}"><span class="co-move-name"${nameAttr(target.en)}>${esc(target.name)}${target.sub ? `<span class="co-move-sub">${esc(target.sub)}</span>` : ''}</span>${counts}${change}</button></li>`;
}
const moveList = (entries, targetOf) => (entries.length ? `<ol class="co-moves">${entries.map(([id, r]) => moveRow(targetOf(id), r)).join('')}</ol>` : '');

/** The groups of a view as buttons (pressed = its areas are listed under them); a group with no area is left out. */
function groupButtons(groups, active) {
  const buttons = GROUP_ORDER.filter(k => groups[k].length).map(k => `<button type="button" class="co-group" data-action="trend-group" data-id="${k}" aria-pressed="${k === active}"><span class="co-group-n data-number">${esc(num(groups[k].length))}</span><span class="co-group-word">${ARROW[k] ? `<span aria-hidden="true">${ARROW[k]}</span> ` : ''}${esc(k === 'small' ? L('ฐานน้อย', 'small base') : WORD[k])}</span></button>`);
  return `<div class="co-groups" role="group" aria-label="${esc(L('กลุ่มตามทิศทาง กดเพื่อดูรายชื่อ', 'Groups by direction; press one to list its areas'))}">${buttons.join('')}</div>`;
}
function groupList(groups, active, targetOf, noun) {
  if (!active || !groups[active]?.length) return '';
  const list = active === 'down' ? byChange(groups[active]).reverse() : byChange(groups[active]);
  const title = active === 'small' ? L(`${WORD.small} ${num(list.length)} ${noun} · ไม่คิดร้อยละ`, `${num(list.length)} ${noun} with a ${WORD.small}: no percentage`)
    : L(`${WORD[active]} ${num(list.length)} ${noun}`, `${num(list.length)} ${noun} ${WORD[active]}`);
  return `<section class="section co-group-list" aria-live="polite"><h3 class="section-heading">${esc(title)}</h3>${moveList(list, targetOf)}</section>`;
}

/* ---------- shared blocks ---------- */
const scope = () => `<p class="hint co-scope">${esc(TREND_SCOPE_NOTE())}</p>`;
const toPlace = () => `<p class="co-switch"><button type="button" class="btn quiet" data-action="set-family" data-id="place">${esc(L('ดูว่ามีสำนักงานใหญ่และสาขากี่แห่ง', 'See how many head offices and branches there are'))}</button></p>`;
const head = (eyebrow, name, en) => `<header class="li-head"><p class="eyebrow">${eyebrow}</p><h2${nameAttr(en)}>${esc(name)}</h2></header>`;

/** One provenance line of a trend view: dataset · source · date · boundary; `lists` adds the VAT list the view also shows. */
export function trendProvenance(c, {lists = false} = {}) {
  const {period, compiled} = trendPeriod(c.trend.doc, LANG_ID);
  const source = lists ? `${TREND_PROVENANCE.source()} · ${PROVENANCE.source()}` : TREND_PROVENANCE.source();
  const date = lists ? `${TREND_PROVENANCE.date(period, compiled)} · ${L('รายชื่อ', 'the list:')} ${PROVENANCE.date()}` : TREND_PROVENANCE.date(period, compiled);
  return `<p class="provenance"><strong>${esc(L('ที่มา', 'Source'))}</strong> ${esc(TREND_PROVENANCE.dataset())} · ${esc(source)} · ${esc(date)} · ${esc(TREND_PROVENANCE.boundary())} · <button type="button" class="link-button" data-action="open-help" data-section="method">${esc(L('วิธีนับ', 'How it counts'))}</button></p>`;
}

/** The two flows of an area as two tiles: the count of the latest 12 months, its change and the month it ends in. */
function flowTiles(rec) {
  return tiles(PARTS.map(p => {
    const r = rec?.[p.id];
    if (!r || r.state === 'insufficient') return {value: '—', label: L(`${SHORT[p.id]} 12 เดือน`, `${SHORT[p.id]}, 12 months`), sub: WORD.insufficient};
    const change = classOf(r) === 'small' ? L(`12 เดือนก่อน ${num(r.base)}`, `${num(r.base)} the 12 months before`) : L(`${changeText(r)} จาก ${num(r.base)}`, `${changeText(r)} from ${num(r.base)}`);
    return {value: num(r.latest), label: L(`${SHORT[p.id]} 12 เดือนถึง ${until(r)}`, `${SHORT[p.id]}, 12 months to ${until(r)}`), sub: change};
  }));
}

/** The months of a place read by the shared trend module, under one heading with the month each flow stops at. */
function monthsSection(doc, at, c) {
  const body = doc ? trendBlock(doc, at, {chip: c.trend.chip, nameOf: c.trend.nameOf, lang: LANG_ID}) : '';
  if (!body) return '';
  return `<section class="section trend-section"><div class="section-heading"><h3>${esc(L('จดใหม่และเลิก รายเดือน', 'Registered and dissolved, by month'))}</h3><span class="hint">${esc(L('ราย', 'juristic persons'))}</span></div>${lastLine(doc, at, LANG_ID)}${body}</section>`;
}

/** The areas that changed most by count, the increases then the decreases; '' when neither exists. */
function moversSection(title, entries, targetOf, {limit = 5, more = true} = {}) {
  const m = movers(entries, limit);
  if (!m.up.length && !m.down.length) return '';
  const block = (label, list) => (list.length ? `<h4 class="co-area-h">${esc(label)}</h4>${moveList(list, targetOf)}` : '');
  const button = more ? `<p><button type="button" class="btn quiet" data-action="open-insights">${esc(L('เปรียบเทียบทุกพื้นที่', 'Compare every area'))}</button></p>` : '';
  return section(title, `${block(L('เพิ่มขึ้นมากที่สุด', 'Rose most'), m.up)}${block(L('ลดลงมากที่สุด', 'Fell most'), m.down)}${button}`,
    esc(L('เรียงตามจำนวนรายที่เปลี่ยน ไม่ใช่ร้อยละ', 'Ordered by the change in count, not by percentage')));
}

/** The finding of an area that has a reading of its own (a province, a district): its number, its counts, its parent, its rank. */
function areaAha({eyebrow, r, m, parent, parentName, rank, peers, actions = ''}) {
  const part = m.part, cls = classOf(r);
  if (cls === 'insufficient') return aha({eyebrow, number: '—', headline: esc(WORD.insufficient), actions});
  const against = parent && parent.state !== 'insufficient' && changeText(parent) ? L(` · ${parentName}ช่วงเดียวกัน ${changeText(parent)}`, ` · ${parentName} over the same months ${changeText(parent)}`) : '';
  const span = L(`12 เดือนถึง ${until(r)} เทียบ 12 เดือนก่อน`, `the 12 months to ${until(r)} against the 12 before`);
  if (m.kind === 'change' && cls !== 'small') {
    const ranked = rank ? L(` · อันดับ ${num(rank.rank)} จาก ${num(rank.of)} ${peers} เรียงจากเพิ่มมากไปลดมาก`, ` · number ${num(rank.rank)} of ${num(rank.of)} ${peers}, from the largest increase`) : '';
    return aha({eyebrow, number: changeText(r),
      headline: esc(L(`นิติบุคคล${LONG[part]}${WORD[cls]}: ${withUnit(r.latest)} จาก ${withUnit(r.base)}`, `Juristic persons ${LONG[part]}: ${WORD[cls]}, ${num(r.latest)} from ${num(r.base)}`)),
      copy: esc(`${span}${against}${ranked}`), actions});
  }
  const small = cls === 'small' ? L(` · ฐานต่ำกว่า ${PCT_MIN_BASE} ราย จึงไม่คิดเป็นร้อยละ`, ` · a base under ${PCT_MIN_BASE}, so no percentage`) : '';
  const change = cls === 'small' ? L(`12 เดือนก่อน ${withUnit(r.base)}`, `${num(r.base)} in the 12 months before`) : L(`${WORD[cls]} ${changeText(r)} จาก ${withUnit(r.base)}`, `${WORD[cls]} ${changeText(r)} from ${num(r.base)}`);
  return aha({eyebrow, number: num(r.latest),
    headline: esc(L(`ราย ${LONG[part]}ใน 12 เดือนถึง ${until(r)}`, `juristic persons ${LONG[part]} in the 12 months to ${until(r)}`)),
    copy: esc(`${change}${small}${against}`), actions});
}

/* ---------- country ---------- */
export function renderCountryTrend(c) {
  const {measure: m, trend: t} = c;
  const part = m.part, th = t.areas.get('TH')?.[part];
  const entries = provinceEntries(c, part);
  const groups = groupsOf(entries);
  const lead = groups.down.length > groups.up.length ? 'down' : 'up';
  const parts = [];
  parts.push(aha({
    eyebrow: L('ข้อค้นพบแรก', 'First finding'),
    number: num(groups[lead].length),
    headline: esc(L(`จาก ${num(entries.length)} จังหวัด มีนิติบุคคล${LONG[part]}${WORD[lead]}`, `of the ${num(entries.length)} provinces: juristic persons ${LONG[part]} ${WORD[lead]}`)),
    copy: th && th.state !== 'insufficient' ? esc(L(`ทั้งประเทศ ${figureText(th)} · 12 เดือนถึง ${until(th)} เทียบ 12 เดือนก่อน · ต่างไม่เกิน ±2% นับเป็นทรงตัว`,
      `Thailand: ${figureText(th)} · the 12 months to ${until(th)} against the 12 before · within ±2% counts as flat`)) : '',
    actions: groupButtons(groups, t.group),
  }));
  parts.push(groupList(groups, t.group, provinceTarget(c), L('จังหวัด', 'provinces')));
  parts.push(flowTiles(t.areas.get('TH')));
  parts.push(scope());
  parts.push(monthsSection(t.doc, 'TH', c));
  const districts = districtEntries(c, part);
  parts.push(districts.length ? moversSection(L(`เขตและอำเภอที่${SHORT[part]}เปลี่ยนมากที่สุด`, `Districts where the ${SHORT[part].toLowerCase()} count changed most`), districts, districtTarget(c, {withProvince: true}))
    : `<p class="hint">${esc(L('กำลังโหลดรายเขตและอำเภอ…', 'Loading the districts…'))}</p>`);
  parts.push(toPlace());
  parts.push(actionBar({kind: 'country'}));
  parts.push(trendProvenance(c));
  return parts.filter(Boolean).join('');
}

/* ---------- province ---------- */
export function renderProvinceTrend(c, id) {
  const {index, measure: m, trend: t} = c;
  const p = index.provinceById.get(id);
  if (!p) return '';
  const part = m.part, rec = t.areas.get(id), r = rec?.[part];
  const bkk = id === 'BKK', dWord = L(bkk ? 'เขต' : 'อำเภอ', 'districts');
  const districts = districtEntries(c, part, id);
  const groups = groupsOf(districts);
  const parts = [];
  parts.push(head(esc(L('จังหวัด', 'Province')), provinceName(p), p.en));
  parts.push(areaAha({eyebrow: L('เทียบ 12 เดือนก่อน', 'Against the 12 months before'), r, m,
    parent: r?.span ? readingOver(t.doc, 'TH', part, r.span) : null, parentName: L('ทั้งประเทศ', 'Thailand'),
    rank: rankByChange(provinceEntries(c, part), id), peers: L('จังหวัด', 'provinces'),
    actions: districts.length ? groupButtons(groups, t.group) : ''}));
  parts.push(groupList(groups, t.group, districtTarget(c), dWord));
  parts.push(flowTiles(rec));
  parts.push(scope());
  parts.push(monthsSection(t.doc, id, c));
  parts.push(districts.length ? moversSection(L(`${bkk ? 'เขต' : 'อำเภอ'}ที่${SHORT[part]}เปลี่ยนมากที่สุด`, `Districts where the ${SHORT[part].toLowerCase()} count changed most`), districts, districtTarget(c), {limit: 3})
    : `<p class="hint">${esc(L('กำลังโหลดรายเขตและอำเภอ…', 'Loading the districts…'))}</p>`);
  parts.push(`<p class="hint">${esc(L(`กด${bkk ? 'เขต' : 'อำเภอ'}บนแผนที่หรือในรายการ เพื่อดูรายเดือน ประเภทธุรกิจ และรายชื่อ`, 'Press a district on the map or in a list for its months, its industries and its list'))}</p>`);
  parts.push(toPlace());
  parts.push(actionBar({kind: 'province', province: provinceName(p)}));
  parts.push(trendProvenance(c));
  return parts.filter(Boolean).join('');
}

/* ---------- district ---------- */
/** The subdistricts of a district by their registrations of the last full year (data/events `s`), each opening its subdistrict. */
function unitsByYear(c, code, part) {
  const file = c.trend.eventsFile;
  const list = c.index.unitsByDistrict.get(code) || [];
  if (!file?.s || !Array.isArray(file.years) || !list.length) return '';
  const partial = !String(file.months?.at(-1) || '').endsWith('-12');
  const k = file.years.length - (partial ? 2 : 1), col = part === 'dissolved' ? 1 : 0;
  if (k < 0) return '';
  const u = c.index.units;
  const rows = list.map(i => ({i, v: file.s[u.code[i]]?.[col]?.[k] ?? 0})).sort((a, b) => b.v - a.v).slice(0, 12);
  const max = Math.max(1, ...rows.map(x => x.v));
  const year = EN ? String(file.years[k]) : String(file.years[k] + 543);
  const items = rows.map(x => `<li><button type="button" class="bar-row" data-action="open-unit" data-id="${x.i}"><span class="bar-name"${nameAttr(u.en[x.i])}>${esc(unitName(c.index, x.i))}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(0.5, (x.v / max) * 100).toFixed(1)}%"></span></span><span class="bar-value data-number">${esc(num(x.v))}${UNIT ? ` <span class="bar-unit">${esc(UNIT)}</span>` : ''}</span></button></li>`).join('');
  const bkk = String(code).startsWith('10');
  return section(L(`${bkk ? 'แขวง' : 'ตำบล'}: ${SHORT[part]}ปี ${year}`, `Subdistricts: ${SHORT[part].toLowerCase()} in ${year}`), `<ol class="bar-list co-bars">${items}</ol>`,
    esc(L(`${bkk ? 'แขวง' : 'ตำบล'}มีข้อมูลรายปี · ปีล่าสุดที่ครบ 12 เดือน`, 'A subdistrict has years only · the latest year with all 12 months')));
}

export function renderDistrictTrend(c, code) {
  const {index, measure: m, trend: t} = c;
  const d = index.districtByCode.get(code);
  if (!d) return '';
  const p = index.provinceById.get(d.p);
  const part = m.part, rec = t.districts?.by.get(code) || null, r = rec?.[part];
  const bkk = d.p === 'BKK';
  const at = trendAt({province: d.p, district: code});
  const parts = [];
  parts.push(head(`${esc(L(bkk ? 'เขต' : 'อำเภอ', 'District'))} · ${esc(provinceName(p))}`, districtName(d, {word: true}), d.en));
  if (r) parts.push(areaAha({eyebrow: L('เทียบ 12 เดือนก่อน', 'Against the 12 months before'), r, m,
    parent: t.areas.get(d.p)?.[part], parentName: provinceName(p),
    rank: rankByChange(districtEntries(c, part, d.p), code), peers: L(`${bkk ? 'เขต' : 'อำเภอ'}ใน${provinceName(p)}ที่คิดร้อยละได้`, `districts of ${provinceName(p)} that carry a percentage`)}));
  parts.push(flowTiles(rec));
  parts.push(scope());
  parts.push(t.eventsDoc ? monthsSection(t.eventsDoc, at, c) : t.eventsFailed ? `<p class="hint">${esc(L('โหลดข้อมูลรายเดือนของพื้นที่นี้ไม่สำเร็จ ส่วนอื่นยังใช้ได้', 'The months of this area did not load; the rest still works'))}</p>`
    : `<p class="hint" id="co-trend-wait">${esc(L('กำลังโหลดข้อมูลรายเดือน…', 'Loading the months…'))}</p>`);
  parts.push(unitsByYear(c, code, part));
  parts.push(toPlace());
  parts.push(actionBar({kind: 'area', place: districtName(d, {word: true}), province: provinceName(p)}));
  parts.push(areaListsShell());
  parts.push(trendProvenance(c, {lists: true}));
  return parts.filter(Boolean).join('');
}

/* ---------- subdistrict ---------- */
export function renderUnitTrend(c, i) {
  const {index, measure: m, trend: t} = c;
  const u = index.units;
  const p = index.provinceById.get(u.p[i]), d = index.districtByCode.get(u.d[i]);
  const part = m.part, r = t.districts?.by.get(u.d[i])?.[part] || null;
  const bkk = u.p[i] === 'BKK';
  const word = bkk ? L('แขวง', 'Khwaeng') : L('ตำบล', 'Subdistrict');
  const parts = [];
  parts.push(`<header class="li-head"><p class="eyebrow">${esc(word)} · ${esc(districtName(d, {word: true}))} · ${esc(provinceName(p))}</p><h2${nameAttr(u.en[i])}>${esc(unitName(index, i, {word: true}))}</h2><div data-locator></div></header>`);
  if (r && d) {
    const dName = districtName(d, {word: true});
    parts.push(`<section class="aha co-parent" aria-label="${esc(dName)}"><p class="eyebrow">${esc(L(`${bkk ? 'เขต' : 'อำเภอ'}ของ${bkk ? 'แขวง' : 'ตำบล'}นี้`, 'Its district'))}</p>
<p class="aha-headline"><span${nameAttr(d.en)}>${esc(dName)}</span>: ${esc(L(`${SHORT[part]} ${figureText(r)}`, `${SHORT[part].toLowerCase()} ${figureText(r)}`))}</p>
<p class="aha-copy">${esc(L(`12 เดือนถึง ${until(r)} เทียบ 12 เดือนก่อน · ${bkk ? 'แขวง' : 'ตำบล'}มีข้อมูลรายปี ดูกราฟด้านล่าง`, `The 12 months to ${until(r)} against the 12 before · a subdistrict has years only, in the chart below`))}</p>
<div class="aha-actions"><button type="button" class="btn" data-action="open-district" data-id="${esc(d.code)}">${esc(L('ดูรายเดือนของ', 'See the months of '))}<span${nameAttr(d.en)}>${esc(dName)}</span></button></div></section>`);
  }
  parts.push(scope());
  parts.push(toPlace());
  parts.push(actionBar({kind: 'area', place: `${unitName(index, i, {word: true})} ${districtName(d, {word: true})}`, province: provinceName(p)}));
  parts.push(areaListsShell());
  parts.push(trendProvenance(c, {lists: true}));
  return parts.filter(Boolean).join('');
}

/* ---------- the table and the short finding of the phone's dock ---------- */
/** The rows of the table for a trend measure: provinces in the country view, the districts of the open province elsewhere. */
export function trendTableRows(c) {
  const m = c.measure, part = m.part;
  const country = c.level === 'country';
  const entries = country ? provinceEntries(c, part) : districtEntries(c, part, c.province);
  const targetOf = country ? provinceTarget(c) : districtTarget(c);
  const text = r => (r.state === 'insufficient' ? WORD.insufficient : m.kind === 'change' ? (classOf(r) === 'small' ? `${movement(r)} · ${L('ฐานน้อย', 'small base')}` : `${changeText(r)} · ${movement(r)}`) : num(r.latest));
  const sorted = m.kind === 'change' ? byChange(entries) : [...entries].sort((a, b) => (b[1].latest ?? -1) - (a[1].latest ?? -1));
  return sorted.map(([id, r]) => { const t = targetOf(id); return {kind: country ? 'P' : 'D', id, name: t.name, en: t.en, value: m.kind === 'change' ? changePct(r) : r.latest, text: text(r)}; });
}

/** One line for the phone's dock (HTML): what the map says at this level, in the measure on view. */
export function trendFinding(c) {
  const {measure: m, trend: t, index} = c;
  const part = m.part;
  if (c.level === 'country') {
    const groups = groupsOf(provinceEntries(c, part));
    const th = t.areas.get('TH')?.[part];
    return esc(L(`${SHORT[part]}: เพิ่มขึ้น ${num(groups.up.length)} · ทรงตัว ${num(groups.flat.length)} · ลดลง ${num(groups.down.length)} จังหวัด${th && changeText(th) ? ` · ทั้งประเทศ ${changeText(th)}` : ''}`,
      `${SHORT[part]}: up in ${num(groups.up.length)}, flat in ${num(groups.flat.length)}, down in ${num(groups.down.length)} provinces${th && changeText(th) ? ` · Thailand ${changeText(th)}` : ''}`));
  }
  const line = (name, en, r) => `<span${nameAttr(en)}>${esc(name)}</span>: ${esc(L(`${SHORT[part]} ${figureText(r)}`, `${SHORT[part].toLowerCase()} ${figureText(r)}`))}`;
  if (c.level === 'province') {
    const p = index.provinceById.get(c.province), r = t.areas.get(c.province)?.[part];
    return p && r ? line(provinceName(p), p.en, r) : '';
  }
  const d = index.districtByCode.get(c.district);
  const r = t.districts?.by.get(c.district)?.[part];
  return d && r ? line(districtName(d, {word: true}), d.en, r) : '';
}

export {WORD, SHORT, LONG, ARROW};
