/**
 * CityMETER · Company — small SVG charts for the panel (pure strings; the panel puts them in the DOM).
 * Colours come from the theme's series variables (assets/theme.css, LDS series, the same HEX in both themes), so the
 * charts follow the page theme without a second palette. Every chart carries role="img" and a sentence that says
 * what it shows; the numbers it draws are also written beside it.
 *
 * The column charts (0.5.5, at the owner's request) stand on the frame of the shared trend module (citymeter-shell
 * 0.7.3, js/shell/trend.js, styled by trend.css): a vertical axis of at most four round values on hairlines, labels
 * as page text beside the drawing, and one column per period whose tip reads its values on a pointer, a tap or the
 * arrow keys of the focused chart — a month or a year without a file is named, never drawn or read as 0. The dates
 * under a chart are page text too, so no text is drawn inside a scaled picture.
 */
import {esc, num} from './format.js';
import {L, isEnglish} from './measures.js';
import {FRAME, axisY, gridSvg, yAxisHtml, hitsSvg, plotAttrs, TIP_HTML} from './shell/trend.js';

const TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const EN_MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2026-10' → 'ต.ค. 2569' | 'Oct 2026' (Thai dates in the Buddhist era, English in the Christian era). */
export function monthLabel(ym, {short = false} = {}) {
  const [y, m] = String(ym).split('-').map(Number);
  if (!y || !m) return String(ym || '');
  if (isEnglish()) return `${EN_MONTH[m - 1]} ${short ? String(y).slice(2) : y}`;
  const be = y + 543;
  return `${TH_MONTH[m - 1]} ${short ? String(be).slice(2) : be}`;
}
export const yearLabel = y => (isEnglish() ? String(y) : String(Number(y) + 543));

const {W, H, PAD} = FRAME;
const lang = () => (isEnglish() ? 'en' : 'th');
const fin = Number.isFinite;
const cap = t => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const NO_FILE = () => L('ไม่มีไฟล์ของเดือนนี้', 'no file for this month');
const NO_DATA = () => L('ไม่มีข้อมูล', 'no data');
/** Slots of equal width between the frame's side margins, one per period. */
const slots = n => { const step = (W - 2 * PAD) / n; return {step, left: i => PAD + i * step}; };
/** A column chart: the shared axis, the marks, a column per period with its tip, the live tip and the dates under it. */
function columnChart({kind, aria, axis, marks, cells, under}) {
  return `<figure class="trend-figure co-chart" data-chart="${kind}"><div ${plotAttrs(lang())}>${yAxisHtml(axis, lang())}`
    + `<svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}" focusable="false">${marks}${hitsSvg(cells)}</svg>`
    + `${TIP_HTML}${under}</div></figure>`;
}
const ends = (a, b) => `<div class="trend-x" aria-hidden="true"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
/** Pairs of columns, new registrations above the zero line and dissolutions below it, on the shared axis. */
function upDown({labels, up, down, width, gapUp, gapDown, tipOf}) {
  const n = labels.length;
  const axis = axisY([0, ...up.filter(fin), ...down.filter(fin).map(v => -v)], {zero: true, integer: true});
  const {y} = axis, base = y(0), {step, left} = slots(n), bw = Math.max(2, step * width), GAP = 12;
  let marks = gridSvg(axis, {skipZero: true});
  const cells = labels.map((label, i) => {
    const x = (left(i) + (step - bw) / 2).toFixed(1), u = up[i], d = down[i];
    if (fin(u)) { if (u) marks += `<rect class="ts-up" x="${x}" y="${y(u).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - y(u)).toFixed(1)}"/>`; }
    else if (gapUp) marks += `<rect class="ts-gap" x="${x}" y="${(base - GAP).toFixed(1)}" width="${bw.toFixed(1)}" height="${GAP}"/>`;
    if (fin(d)) { if (d) marks += `<rect class="ts-down" x="${x}" y="${base.toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(-d) - base).toFixed(1)}"/>`; }
    else if (gapDown && fin(u)) marks += `<rect class="ts-gap" x="${x}" y="${base.toFixed(1)}" width="${bw.toFixed(1)}" height="${GAP}"/>`;
    return {a: left(i), b: left(i) + step, tip: tipOf(label, i)};
  });
  marks += `<line class="ts-axis" x1="0" x2="${W}" y1="${base.toFixed(1)}" y2="${base.toFixed(1)}"/>`;
  return {axis, marks, cells};
}

/**
 * Monthly births and deaths: new registrations above the axis, dissolutions below it, one pair of columns per month.
 * `months` ['2022-01', …]; `up`, `down` arrays of numbers or null (null = no file for that month: drawn as a gap with a
 * dashed mark and named in the tip, never as 0); `gapLabel` names a dissolution month left blank on purpose.
 */
export function birthsDeaths({months, up, down, upLabel, downLabel, gapLabel = null}) {
  const n = months.length;
  if (!n) return '';
  const value = (label, v, missing) => (fin(v) ? `${cap(label)} ${num(v)}` : `${cap(label)}: ${missing}`);
  const tipOf = (m, i) => (!fin(up[i]) && !fin(down[i]) ? [monthLabel(m), NO_FILE()]
    : [monthLabel(m), value(upLabel, up[i], NO_FILE()), value(downLabel, down[i], gapLabel || NO_FILE())]);
  const drawn = upDown({labels: months, up, down, width: 0.72, gapUp: true, gapDown: !!gapLabel, tipOf});
  const aria = L(`${upLabel}และ${downLabel}รายเดือน ${monthLabel(months[0])} ถึง ${monthLabel(months[n - 1])}`, `${upLabel} and ${downLabel} by month, ${monthLabel(months[0])} to ${monthLabel(months[n - 1])}`);
  return columnChart({kind: 'births-deaths-month', aria, ...drawn, under: ends(monthLabel(months[0]), monthLabel(months[n - 1]))});
}

/**
 * Yearly births and deaths (0.5.0, a subdistrict's DBD registrations and dissolutions): one pair of columns per year,
 * new registrations above the axis and dissolutions below it; `partial` names the last year when it is not complete,
 * marked * under its column and in its tip. Every year is named under its own column (a short series).
 */
export function birthsDeathsYears({years, up, down, upLabel, downLabel, partial = ''}) {
  const n = years.length;
  if (!n) return '';
  const value = (label, v) => (fin(v) ? `${cap(label)} ${num(v)}` : `${cap(label)}: ${NO_DATA()}`);
  const title = (y, i) => `${yearLabel(y)}${i === n - 1 && partial ? ` (${partial})` : ''}`;
  const drawn = upDown({labels: years, up, down, width: 0.56, gapUp: false, gapDown: false, tipOf: (y, i) => [title(y, i), value(upLabel, up[i]), value(downLabel, down[i])]});
  const under = `<div class="trend-x co-x-years" aria-hidden="true" style="--n:${n}">${years.map((y, i) => `<span>${esc(yearLabel(y) + (i === n - 1 && partial ? '*' : ''))}</span>`).join('')}</div>`;
  const aria = L(`${upLabel}และ${downLabel}รายปี ${yearLabel(years[0])} ถึง ${yearLabel(years[n - 1])}${partial ? ` (${partial})` : ''}`,
    `${upLabel} and ${downLabel} by year, ${yearLabel(years[0])} to ${yearLabel(years[n - 1])}${partial ? ` (${partial})` : ''}`);
  return columnChart({kind: 'births-deaths-year', aria, ...drawn, under});
}

/** Stacked yearly columns (head offices + branches still registered, by the year their VAT registration began). */
/** `b` null = one series (founding years, 0.4.8); `aria` names what a chart of another kind shows. */
export function stackedYears({years, a, b = null, aLabel, bLabel = '', aria = null}) {
  const n = years.length;
  if (!n) return '';
  const total = i => (a[i] || 0) + (b ? b[i] || 0 : 0);
  const axis = axisY([0, ...years.map((_, i) => total(i))], {zero: true, integer: true});
  const {y} = axis, base = y(0), {step, left} = slots(n), bw = Math.max(2, step * 0.78);
  let marks = gridSvg(axis, {skipZero: true});
  const cells = years.map((yr, i) => {
    const x = (left(i) + (step - bw) / 2).toFixed(1), va = a[i] || 0, vb = b ? b[i] || 0 : 0;
    if (va) marks += `<rect class="ts-a" x="${x}" y="${y(va).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - y(va)).toFixed(1)}"/>`;
    if (vb) marks += `<rect class="ts-b" x="${x}" y="${y(va + vb).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(va) - y(va + vb)).toFixed(1)}"/>`;
    return {a: left(i), b: left(i) + step, tip: [yearLabel(yr), `${cap(aLabel)} ${num(va)}`, ...(b ? [`${cap(bLabel)} ${num(vb)}`] : [])]};
  });
  marks += `<line class="ts-axis" x1="0" x2="${W}" y1="${base.toFixed(1)}" y2="${base.toFixed(1)}"/>`;
  const label = aria || L(`${aLabel}และ${bLabel}ที่ยังจด VAT อยู่ ตามปีที่เริ่มจด ${yearLabel(years[0])}–${yearLabel(years[n - 1])}`, `${aLabel} and ${bLabel} still registered, by the year their VAT registration began, ${years[0]}–${years[n - 1]}`);
  return columnChart({kind: 'years-stacked', aria: label, axis, marks, cells, under: ends(yearLabel(years[0]), yearLabel(years[n - 1]))});
}

/** Horizontal bars: items [{name, value, action?, id?, lang?, sub?}], the longest bar = the largest value. */
export function barList(items, {unit = '', action = '', max = null} = {}) {
  if (!items.length) return '';
  const top = max ?? Math.max(1, ...items.map(x => x.value));
  return `<ol class="bar-list co-bars">${items.map(x => {
    const w = Math.max(0.5, (x.value / top) * 100).toFixed(1);
    const name = `<span class="bar-name"${x.lang ? ` lang="${x.lang}" translate="no"` : ''}>${esc(x.name)}${x.sub ? `<span class="bar-sub">${esc(x.sub)}</span>` : ''}</span>`;
    const body = `${name}<span class="bar-track"><span class="bar-fill" style="width:${w}%"></span></span><span class="bar-value data-number">${esc(num(x.value))}${unit ? ` <span class="bar-unit">${esc(unit)}</span>` : ''}</span>`;
    const act = x.action || action;
    return `<li>${act ? `<button type="button" class="bar-row" data-action="${esc(act)}" data-id="${esc(x.id)}">${body}</button>` : `<div class="bar-row">${body}</div>`}</li>`;
  }).join('')}</ol>`;
}

/** One 100% bar of parts [{label, value, series}] with its legend in words (the colour is never the only cue). */
export function partsBar(parts) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total) return '';
  const shown = parts.filter(p => p.value > 0);
  const pct = v => (100 * v / total);
  return `<div class="co-parts" role="img" aria-label="${esc(shown.map(p => `${p.label} ${pct(p.value).toFixed(1)}%`).join(' · '))}">
<div class="co-parts-bar">${shown.map(p => `<span class="co-part" style="width:${pct(p.value).toFixed(2)}%;background:var(--series-${p.series}-fill)"></span>`).join('')}</div>
<ul class="co-parts-keys">${shown.map(p => `<li><i style="background:var(--series-${p.series}-fill)"></i>${esc(p.label)} <span class="data-number">${esc(pct(p.value) < 0.1 ? '<0.1' : pct(p.value).toFixed(1))}%</span> <span class="muted data-number">${esc(num(p.value))}</span></li>`).join('')}</ul></div>`;
}
