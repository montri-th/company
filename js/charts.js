/**
 * CityMETER · Company — small SVG charts for the panel (pure strings; the panel puts them in the DOM).
 * Colours come from the theme's series variables (assets/theme.css, LDS series, the same HEX in both themes), so the
 * charts follow the page theme without a second palette. Every chart carries role="img" and a sentence that says
 * what it shows; the numbers it draws are also written beside it.
 */
import {esc, num} from './format.js';
import {L, isEnglish} from './measures.js';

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

/**
 * Monthly births and deaths: new registrations above the axis, dissolutions below it, one pair of columns per month.
 * `months` ['2022-01', …]; `up`, `down` arrays of numbers or null (null = no file for that month: drawn as a gap with a
 * hatch mark, never as 0).
 */
export function birthsDeaths({months, up, down, upLabel, downLabel, height = 150, gapLabel = null}) {
  const n = months.length;
  if (!n) return '';
  const W = 320, H = height, mid = Math.round(H * 0.6), padL = 4, padR = 4;
  const maxUp = Math.max(1, ...up.filter(Number.isFinite)), maxDown = Math.max(1, ...down.filter(Number.isFinite));
  const scale = Math.max(maxUp / (mid - 14), maxDown / (H - mid - 12));
  const step = (W - padL - padR) / n, bw = Math.max(1, step * 0.72);
  let bars = '';
  months.forEach((m, i) => {
    const x = (padL + i * step + (step - bw) / 2).toFixed(2);
    const u = up[i], d = down[i];
    if (Number.isFinite(u)) { const h = u / scale; bars += `<rect class="ts-up" x="${x}" y="${(mid - h).toFixed(1)}" width="${bw.toFixed(2)}" height="${h.toFixed(1)}"><title>${esc(`${monthLabel(m)} · ${upLabel} ${num(u)}`)}</title></rect>`; }
    else bars += `<rect class="ts-gap" x="${x}" y="${mid - 10}" width="${bw.toFixed(2)}" height="10"><title>${esc(`${monthLabel(m)} · ${L('ไม่มีไฟล์ของเดือนนี้', 'no file for this month')}`)}</title></rect>`;
    if (Number.isFinite(d)) { const h = d / scale; bars += `<rect class="ts-down" x="${x}" y="${mid}" width="${bw.toFixed(2)}" height="${h.toFixed(1)}"><title>${esc(`${monthLabel(m)} · ${downLabel} ${num(d)}`)}</title></rect>`; }
    else if (gapLabel && Number.isFinite(u)) bars += `<rect class="ts-gap" x="${x}" y="${mid}" width="${bw.toFixed(2)}" height="10"><title>${esc(`${monthLabel(m)} · ${gapLabel}`)}</title></rect>`;
  });
  // year ticks: January of every year (the first month when it is not January)
  let ticks = '';
  months.forEach((m, i) => {
    if (i === 0 || m.endsWith('-01')) {
      const x = padL + i * step;
      ticks += `<line class="ts-tick" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${H - 12}" y2="${H - 8}"/><text class="ts-label" x="${(x + 2).toFixed(1)}" y="${H - 1}">${esc(yearLabel(m.slice(0, 4)))}</text>`;
    }
  });
  const last = n - 1;
  const aria = L(`${upLabel}และ${downLabel}รายเดือน ${monthLabel(months[0])} ถึง ${monthLabel(months[last])}`, `${upLabel} and ${downLabel} by month, ${monthLabel(months[0])} to ${monthLabel(months[last])}`);
  return `<svg class="ts-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}" preserveAspectRatio="none">
<line class="ts-axis" x1="0" x2="${W}" y1="${mid}" y2="${mid}"/>${bars}${ticks}</svg>`;
}

/**
 * Yearly births and deaths (0.5.0, a subdistrict's DBD registrations and dissolutions): one pair of columns per year,
 * new registrations above the axis and dissolutions below it; `partial` names the last year when it is not complete.
 */
export function birthsDeathsYears({years, up, down, upLabel, downLabel, height = 120, partial = ''}) {
  const n = years.length;
  if (!n) return '';
  const W = 320, H = height, mid = Math.round(H * 0.58), pad = 4;
  const maxUp = Math.max(1, ...up.filter(Number.isFinite)), maxDown = Math.max(1, ...down.filter(Number.isFinite));
  const scale = Math.max(maxUp / (mid - 16), maxDown / (H - mid - 24));
  const step = (W - 2 * pad) / n, bw = Math.max(1, step * 0.56);
  let bars = '', ticks = '';
  years.forEach((y, i) => {
    const x = pad + i * step + (step - bw) / 2;
    const last = i === n - 1 && partial;
    const tail = last ? ` (${partial})` : '';
    const u = up[i], d = down[i];
    const cx = (x + bw / 2).toFixed(1);
    if (Number.isFinite(u)) { const h = u / scale; bars += `<rect class="ts-up" x="${x.toFixed(2)}" y="${(mid - h).toFixed(1)}" width="${bw.toFixed(2)}" height="${h.toFixed(1)}"><title>${esc(`${yearLabel(y)}${tail} · ${upLabel} ${num(u)}`)}</title></rect><text class="ts-value" x="${cx}" y="${(mid - h - 3).toFixed(1)}" text-anchor="middle" aria-hidden="true">${esc(num(u))}</text>`; }
    if (Number.isFinite(d)) { const h = d / scale; bars += `<rect class="ts-down" x="${x.toFixed(2)}" y="${mid}" width="${bw.toFixed(2)}" height="${h.toFixed(1)}"><title>${esc(`${yearLabel(y)}${tail} · ${downLabel} ${num(d)}`)}</title></rect><text class="ts-value" x="${cx}" y="${(mid + h + 10).toFixed(1)}" text-anchor="middle" aria-hidden="true">${esc(num(d))}</text>`; }
    ticks += `<text class="ts-label" x="${(x + bw / 2).toFixed(1)}" y="${H - 1}" text-anchor="middle">${esc(yearLabel(y) + (last ? '*' : ''))}</text>`;
  });
  const aria = L(`${upLabel}และ${downLabel}รายปี ${yearLabel(years[0])} ถึง ${yearLabel(years[n - 1])}${partial ? ` (${partial})` : ''}`,
    `${upLabel} and ${downLabel} by year, ${yearLabel(years[0])} to ${yearLabel(years[n - 1])}${partial ? ` (${partial})` : ''}`);
  return `<svg class="ts-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}" preserveAspectRatio="none">
<line class="ts-axis" x1="0" x2="${W}" y1="${mid}" y2="${mid}"/>${bars}${ticks}</svg>`;
}

/** Stacked yearly columns (head offices + branches still registered, by the year their VAT registration began). */
/** `b` null = one series (founding years, 0.4.8); `aria` names what a chart of another kind shows. */
export function stackedYears({years, a, b = null, aLabel, bLabel = '', height = 120, aria = null}) {
  const n = years.length;
  if (!n) return '';
  const W = 320, H = height, base = H - 14;
  const max = Math.max(1, ...years.map((_, i) => (a[i] || 0) + (b ? b[i] || 0 : 0)));
  const step = W / n, bw = Math.max(1, step * 0.78);
  let bars = '', ticks = '';
  years.forEach((y, i) => {
    const x = (i * step + (step - bw) / 2).toFixed(2);
    const ha = ((a[i] || 0) / max) * (base - 6), hb = b ? ((b[i] || 0) / max) * (base - 6) : 0;
    const t = `<title>${esc(b ? `${yearLabel(y)} · ${aLabel} ${num(a[i] || 0)} · ${bLabel} ${num(b[i] || 0)}` : `${yearLabel(y)} · ${aLabel} ${num(a[i] || 0)}`)}</title>`;
    bars += `<rect class="ts-a" x="${x}" y="${(base - ha).toFixed(1)}" width="${bw.toFixed(2)}" height="${ha.toFixed(1)}">${t}</rect>`;
    if (b) bars += `<rect class="ts-b" x="${x}" y="${(base - ha - hb).toFixed(1)}" width="${bw.toFixed(2)}" height="${hb.toFixed(1)}">${t}</rect>`;
    if (i === 0 || i === n - 1 || Number(y) % 10 === 0) ticks += `<text class="ts-label" x="${(i * step + step / 2).toFixed(1)}" y="${H - 1}" text-anchor="middle">${esc(yearLabel(y))}</text>`;
  });
  const label = aria || L(`${aLabel}และ${bLabel}ที่ยังจด VAT อยู่ ตามปีที่เริ่มจด ${yearLabel(years[0])}–${yearLabel(years[n - 1])}`, `${aLabel} and ${bLabel} still registered, by the year their VAT registration began, ${years[0]}–${years[n - 1]}`);
  return `<svg class="ts-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}" preserveAspectRatio="none">
<line class="ts-axis" x1="0" x2="${W}" y1="${base}" y2="${base}"/>${bars}${ticks}</svg>`;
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
