/**
 * CityMETER · Company — juristic persons registered and dissolved over time in the panel (0.6.0), read with the shared
 * trend module (citymeter-shell, js/shell/trend.js) the way every demo reads a series; modelled on Factory's
 * js/trend-view.js.
 *
 * One measure with two flows (kind S3: จดใหม่ above the line, เลิก below it, the net line between): the country and a
 * province from `data/trend/companies.json`, a district from its province's months turned into the same contract
 * (js/trend-data.js `eventsTrendDoc`). A flow is read part by part — the sentence and the badge of the registrations,
 * then of the dissolutions — because a percentage of a net that changes sign says nothing (the shared module since
 * 0.7.4). Each part is read to its own last counted month: the registrations to the last month of the files, the
 * dissolutions to the month before one that could not be fully counted, and the line under the heading says which.
 * A subdistrict has years only (data/events `s`): it keeps its own yearly chart (js/panel.js `eventsBlock`).
 *
 * One rule of this page sits on top of the shared reading (`partReadings`): where the 12 months before held fewer
 * than `PCT_MIN_BASE`, the sentence and the badge give the difference as a count, not as a percentage — the same rule
 * the map, the ranking and the first finding follow, so one screen never withholds a percentage and prints it too.
 * Everywhere else the output is the shared module's `readings`, byte for byte (tests/trend.test.js holds it there).
 */
import {chartHtml, tableHtml, chipsHtml, chipsOf, summaryText, badgeHtml, direction, partsOf, pctText, deltaText, periodLabel, spanLabel, dateLabel, lastMeasured, seriesOf, isMeasured, TREND_SCHEMA} from './shell/trend.js';
import {PARTS, PCT_MIN_BASE} from './trend-data.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** The range chip on view: the reader's when the place offers it, else five years where the file has them, else everything. */
export function chipFor(doc, at, chip = '') {
  const ids = chipsOf(doc, at);
  if (chip && ids.includes(chip)) return chip;
  return ids.includes('5y') ? '5y' : 'all';
}

/** A place has something to read when a part has a measured month. */
export const hasTrend = (doc, at) => Boolean(doc?.areas?.[at]) && PARTS.some(p => seriesOf(doc, at, p.id).some(q => isMeasured(q.state)));

/**
 * Where the measured months stop, part by part: “ข้อมูลล่าสุด พ.ย. 2569” when both parts stop together, else
 * “ข้อมูลล่าสุด: จดใหม่ พ.ย. 2569 · เลิก ต.ค. 2569 (พ.ย. 2569 นับไม่ครบ จึงเว้นว่าง)”.
 */
export function lastLine(doc, at, lang = 'th') {
  const e = lang === 'en';
  const last = PARTS.map(p => ({p, last: lastMeasured(seriesOf(doc, at, p.id))})).filter(x => x.last);
  if (!last.length) return '';
  const periods = [...new Set(last.map(x => x.last.period))];
  if (periods.length === 1) return `<p class="hint trend-last">${esc(e ? `Latest data ${periodLabel(periods[0], lang)}` : `ข้อมูลล่าสุด ${periodLabel(periods[0], lang)}`)}</p>`;
  const end = doc.time?.end || '';
  const behind = last.filter(x => x.last.period < end).map(x => x.last.period);
  const why = behind.length ? (e ? ` (${periodLabel(end, lang)} was not fully counted and is left blank)` : ` (${periodLabel(end, lang)} นับไม่ครบ จึงเว้นว่าง)`) : '';
  const parts = last.map(x => `${e ? x.p.en.toLowerCase() : x.p.th} ${periodLabel(x.last.period, lang)}`).join(' · ');
  return `<p class="hint trend-last">${esc(e ? `Latest data: ${parts}${why}` : `ข้อมูลล่าสุด: ${parts}${why}`)}</p>`;
}

/** A reading whose 12 months before are under the page's base for a percentage (js/trend-data.js `PCT_MIN_BASE`). */
export const smallBase = d => ['up', 'flat', 'down'].includes(d?.state) && d.grain === 'month' && Number.isFinite(d.base?.value) && d.base.value < PCT_MIN_BASE;

const TH = /[\u0E00-\u0E7F]/;
const asPart = (doc, part) => ({...doc, measure: {...doc.measure, th: part.th ?? doc.measure.th, en: part.en ?? doc.measure.en}});

/**
 * The sentence and the badge of each part, as the shared `readings` writes them, with this page's rule for a small
 * base: “(+84.2%)” becomes “(+16 ราย · ฐานต่ำกว่า 20 ราย จึงไม่คิดเป็นร้อยละ)” and the badge carries the count. On the
 * English page a name that exists only in Thai (a district) is marked as Thai inside its sentence.
 */
export function partReadings(doc, at, {chip = 'all', lang = 'th', nameOf = a => a} = {}) {
  const e = lang === 'en';
  const unit = e ? doc.measure.unitEn || doc.measure.unit : doc.measure.unit;
  const name = String(nameOf(at, lang) ?? '');
  const rows = (partsOf(doc) || []).map(p => {
    const d = direction(doc, at, {chip, part: p.id});
    const small = smallBase(d);
    let text = summaryText(asPart(doc, p), at, {chip, part: p.id, lang, nameOf});
    if (small && Number.isFinite(d.pct)) {
      text = text.replace(`(${pctText(d.pct)})`, e
        ? `(${deltaText(d.delta, lang)} ${unit} · fewer than ${PCT_MIN_BASE} before, so no percentage)`
        : `(${deltaText(d.delta, lang)} ${unit} · ฐานต่ำกว่า ${PCT_MIN_BASE} ราย จึงไม่คิดเป็นร้อยละ)`);
    }
    let html = esc(text);
    if (e && name && TH.test(name) && html.startsWith(esc(name))) html = `<span lang="th" translate="no">${esc(name)}</span>${html.slice(esc(name).length)}`;
    return {p, html, small, badge: badgeHtml(small ? {...d, pct: null} : d, {lang})};
  });
  return {
    small: rows.some(r => r.small),
    summary: rows.map(r => `<p class="trend-summary" data-part="${esc(r.p.id)}">${r.html}</p>`).join(''),
    badge: `<div class="trend-part-badges">${rows.map(r => `<div class="trend-part-badge" data-part="${esc(r.p.id)}"><span class="trend-part-name">${esc(e ? r.p.en : r.p.th)}</span>${r.badge}</div>`).join('')}</div>`,
  };
}

/**
 * The readings of one place: the question, a sentence a part, the chart with its tips, a badge a part, the table behind
 * “ดูเป็นตาราง” and the range chips. '' when the place has no measured month (the section is then left out).
 */
export function trendBlock(doc, at, {chip = '', nameOf = a => a, lang = 'th'} = {}) {
  if (!hasTrend(doc, at)) return '';
  const e = lang === 'en';
  const c = chipFor(doc, at, chip);
  const question = e ? doc.display?.questionEn : doc.display?.question;
  const read = partReadings(doc, at, {chip: c, lang, nameOf});
  return `<div class="trend" data-schema="${TREND_SCHEMA}" data-measure="${esc(doc.measure.id)}" data-scale="${esc(doc.display?.scale || 'landometer-series-10-v8')}">`
    + (question ? `<p class="trend-question">${esc(question)}</p>` : '')
    + read.summary
    + chartHtml(doc, at, {chip: c, lang, nameOf})
    + read.badge
    + `<details class="trend-table-fold"><summary>${e ? 'Show as a table' : 'ดูเป็นตาราง'}</summary>${tableHtml(doc, at, {chip: c, lang, nameOf})}</details>`
    + chipsHtml(doc, at, {chip: c, lang})
    + '</div>';
}

/** The months the file holds and the month it was put together, for the view's one provenance line. */
export function trendPeriod(doc, lang = 'th') {
  if (!doc?.time) return {period: '', compiled: ''};
  const read = dateLabel(doc.source?.retrievedAt, lang);
  return {period: spanLabel(doc.time.start, doc.time.end, lang), compiled: read ? read.replace(/^\d+ /, '') : ''};
}
