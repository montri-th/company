/**
 * CityMETER · Company — “เปรียบเทียบพื้นที่”, the tray under the map (0.6.0, the family's: Factory's insights tray).
 * Every area the map colours, in the map's own colours, ordered by the measure on view; each row opens its area, so the
 * tray reads the map without the map. Pure HTML strings.
 *
 * A change in percent draws from a zero line — decreases to the left, increases to the right — in the LDS `delta` sample
 * its area has on the map; an area whose percentage is withheld (a base under 20) is listed after the others with its
 * two counts and no bar. In the country view a second tab ranks the districts of the whole country by the change in
 * count (the map shows provinces there, so its bars carry no map colour). A count draws plain bars from zero.
 */
import {esc, num} from './format.js';
import {L, nameOf, unitWord} from './measures.js';
import {provinceName, districtName, unitName, nameAttr} from './panel.js';
import {valueOf, unitValue} from './model.js';
import {classOf, changePct, PCT_MIN_BASE} from './trend-data.js';
import {provinceEntries, districtEntries, byChange, movers, changeText, until, SHORT, WORD, ARROW} from './panel-trend.js';

const COUNT_LIMIT = 40;
const movement = r => `${num(r.base)} → ${num(r.latest)}`;

function targetOf(c, kind, id) {
  if (kind === 'P') { const p = c.index.provinceById.get(id); return {action: 'open-province', id, name: provinceName(p), en: p?.en || ''}; }
  if (kind === 'D') { const d = c.index.districtByCode.get(id); return {action: 'open-district', id, name: districtName(d, {word: true}), en: d?.en, sub: provinceName(c.index.provinceById.get(d.p))}; }
  return {action: 'open-unit', id, name: unitName(c.index, id, {word: true}), en: c.index.units.en[id], sub: districtName(c.index.districtByCode.get(c.index.units.d[id]))};
}
const nameCell = (t, {sub = false} = {}) => `<span class="cmp-name"${nameAttr(t.en)}>${esc(t.name)}${sub && t.sub ? `<span class="cmp-sub">${esc(t.sub)}</span>` : ''}</span>`;

/** A row drawn from the zero line: `share` −1 … 1 of the half track, `fill` the map's colour (or none: the neutral ink). */
function divergingRow(t, {share, fill, value, counts, cls, sub}) {
  const width = `${Math.max(1.5, Math.abs(share) * 100).toFixed(1)}%`;
  const bar = `<i${fill ? ` style="width:${width};background:${fill}"` : ` style="width:${width}"`}></i>`;
  const track = share === null ? '<span class="cmp-track is-none" aria-hidden="true"></span>'
    : `<span class="cmp-track" aria-hidden="true"><span class="cmp-half cmp-neg">${share < 0 ? bar : ''}</span><span class="cmp-half cmp-pos">${share > 0 ? bar : ''}</span></span>`;
  const word = ARROW[cls] ? `<span aria-hidden="true">${ARROW[cls]}</span>` : '';
  return `<li><button type="button" class="cmp-row" data-action="${t.action}" data-id="${esc(t.id)}">${nameCell(t, {sub})}${track}<span class="cmp-value data-number">${word}${esc(value)}${WORD[cls] && ARROW[cls] ? `<span class="sr-only"> ${esc(WORD[cls])}</span>` : ''}</span><span class="cmp-counts data-number">${esc(counts)}</span></button></li>`;
}
function barRow(t, {share, fill, value, sub}) {
  const bar = `<i style="width:${Math.max(0.5, share * 100).toFixed(1)}%${fill ? `;background:${fill}` : ''}"></i>`;
  return `<li><button type="button" class="cmp-row is-bar" data-action="${t.action}" data-id="${esc(t.id)}">${nameCell(t, {sub})}<span class="cmp-track is-bar" aria-hidden="true">${bar}</span><span class="cmp-value data-number">${esc(value)}</span></button></li>`;
}

/** The provinces, or the districts of the open province, by the change in percent of the measure's flow. */
function changeRows(c, fills) {
  const part = c.measure.part, country = c.level === 'country';
  const entries = byChange(country ? provinceEntries(c, part) : districtEntries(c, part, c.province));
  const max = Math.max(1, ...entries.map(([, r]) => Math.abs(changePct(r) ?? 0)));
  return entries.map(([id, r]) => {
    const cls = classOf(r), pct = changePct(r), t = targetOf(c, country ? 'P' : 'D', id);
    return divergingRow(t, {share: pct === null ? null : pct / max, fill: fills?.get(id)?.fill && !fills.get(id).soft ? fills.get(id).fill : '',
      value: cls === 'small' ? L('ฐานน้อย', 'small base') : cls === 'insufficient' ? WORD.insufficient : changeText(r), counts: cls === 'insufficient' ? '' : movement(r), cls});
  }).join('');
}
/** The districts of the whole country whose count rose and fell most (by count, never a percentage of a small base). */
function nationwideRows(c) {
  const part = c.measure.part;
  const m = movers(districtEntries(c, part), 15);
  const max = Math.max(1, ...[...m.up, ...m.down].map(([, r]) => Math.abs(r.delta)));
  const row = ([id, r]) => divergingRow(targetOf(c, 'D', id), {share: r.delta / max, fill: '', sub: true, cls: r.delta > 0 ? 'up' : 'down',
    value: `${r.delta > 0 ? '+' : '−'}${num(Math.abs(r.delta))}`, counts: movement(r)});
  return [...m.up, ...m.down.reverse()].map(row).join('');
}
function countRows(c, fills) {
  const m = c.measure, country = c.level === 'country';
  let rows;
  if (m.family === 'trend') {
    const part = m.part;
    rows = (country ? provinceEntries(c, part) : districtEntries(c, part, c.province)).filter(([, r]) => r.state !== 'insufficient').map(([id, r]) => ({kind: country ? 'P' : 'D', id, v: r.latest, fill: fills?.get(id)?.fill || ''}));
  } else if (country) rows = c.index.provinces.map(p => ({kind: 'P', id: p.id, v: valueOf(m.key, p), fill: fills?.get(p.id)?.fill || ''}));
  else rows = (c.index.unitsByProvince.get(c.province) || []).map(i => ({kind: 'S', id: i, v: unitValue(c.index, m.key, i), fill: fills?.get(i)?.fill || ''}));
  rows.sort((a, b) => b.v - a.v);
  const total = rows.length, max = Math.max(1, rows[0]?.v || 0);
  const shown = rows.slice(0, COUNT_LIMIT);
  return {html: shown.map(x => barRow(targetOf(c, x.kind, x.id), {share: x.v / max, fill: x.fill, value: num(x.v), sub: x.kind === 'S'})).join(''), total, shown: shown.length};
}

/**
 * The tray of the view on screen: {scope, tabs: [{id, label}], tab, html}. `fills` is the map's own Map id → {fill, soft}
 * of the areas drawn (provinces in the country view, districts for a trend measure, subdistricts for a count).
 */
export function compareView(c, {tab = 'areas', fills = null} = {}) {
  const m = c.measure, trend = m.family === 'trend', country = c.level === 'country';
  const bkk = c.province === 'BKK';
  const areaWord = country ? L('จังหวัด', 'Provinces') : trend ? L(bkk ? 'เขต' : 'อำเภอ', 'Districts') : L(bkk ? 'แขวง' : 'ตำบล', 'Subdistricts');
  const tabs = [{id: 'areas', label: areaWord}];
  if (trend && country && c.trend?.districts) tabs.push({id: 'districts', label: L('เขตและอำเภอทั่วประเทศ', 'Districts nationwide')});
  const on = tabs.some(t => t.id === tab) ? tab : 'areas';
  const where = country ? L('ทั้งประเทศ', 'Thailand') : provinceName(c.index.provinceById.get(c.province));
  if (c.company) return {scope: '', tabs: [], tab: on, html: `<p class="hint">${esc(L('ปิดนิติบุคคลที่เปิดอยู่เพื่อเปรียบเทียบพื้นที่', 'Close the open juristic person to compare areas'))}</p>`};
  if (trend) {
    const sample = (country ? c.trend.areas.get('TH') : c.trend.areas.get(c.province))?.[m.part];
    const span = sample?.span ? L(`12 เดือนถึง ${until(sample)} เทียบ 12 เดือนก่อน`, `the 12 months to ${until(sample)} against the 12 before`) : '';
    if (on === 'districts') {
      return {scope: `${L('ทั้งประเทศ', 'Thailand')} · ${SHORT[m.part]} · ${span}`, tabs, tab: on,
        html: `<p class="chart-caption">${esc(L('15 เขตและอำเภอที่จำนวนเพิ่มขึ้นมากที่สุด และ 15 แห่งที่ลดลงมากที่สุด เรียงตามจำนวนรายที่เปลี่ยน', 'The 15 districts whose count rose most and the 15 that fell most, by the change in count'))}</p><ol class="cmp-list">${nationwideRows(c)}</ol>`};
    }
    if (!country && !c.trend.districts) return {scope: where, tabs, tab: on, html: `<p class="hint">${esc(L('กำลังโหลดรายเขตและอำเภอ…', 'Loading the districts…'))}</p>`};
    if (m.kind === 'change') {
      return {scope: `${where} · ${nameOf(m)} · ${span}`, tabs, tab: on,
        html: `<p class="chart-caption">${esc(L(`แท่งไปทางขวา = เพิ่มขึ้น ทางซ้าย = ลดลง สีเดียวกับแผนที่ · พื้นที่ที่ 12 เดือนก่อนไม่ถึง ${PCT_MIN_BASE} ราย ไม่คิดร้อยละ`, `A bar to the right is an increase, to the left a decrease, in the map’s colour · an area with fewer than ${PCT_MIN_BASE} in the 12 months before carries no percentage`))}</p><ol class="cmp-list">${changeRows(c, fills)}</ol>`};
    }
  }
  const rows = countRows(c, fills);
  const span = trend ? (() => { const s = (country ? c.trend.areas.get('TH') : c.trend.areas.get(c.province))?.[m.part]; return s?.span ? ` · ${L(`12 เดือนถึง ${until(s)}`, `the 12 months to ${until(s)}`)}` : ''; })() : '';
  const more = rows.total > rows.shown ? `<p class="hint">${esc(L(`แสดง ${num(rows.shown)} จาก ${num(rows.total)} พื้นที่ · ที่เหลืออยู่ในตาราง`, `${num(rows.shown)} of ${num(rows.total)} areas · the rest are in the table`))}</p>` : '';
  return {scope: `${where} · ${nameOf(m)} (${unitWord(m)})${span}`, tabs, tab: on, html: `<ol class="cmp-list">${rows.html}</ol>${more}`};
}
