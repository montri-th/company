/**
 * CityMETER · Company — the next question a reader has at each view, answered outside the page (0.6.0, the family's
 * action bar: Factory js/ask.js, Hotel 0.3.3).
 *
 * The page says where registrations rise or fall; it cannot say why. “ถาม Google AI” opens Google Search with a question
 * written for the view — the country or a province (what is opening and closing, and why), a district or a subdistrict,
 * a building or a place, a juristic person (what it does, its branches, recent news) — and Google answers at the top of
 * its results (AI Overview). Never a link straight into AI Mode (`udm=50`): Google stops one that comes from another
 * site at “Continue with this search?” (Hotel 0.3.3, measured 2026-11-02). Google Maps searches the name; Street View
 * opens only where the view has a point (a building or a place).
 *
 * Pure: labels and https URLs built from public names only — an area, a place of a CityMETER dataset, or the registered
 * name of a juristic person as the Revenue Department's open list prints it. An entity whose name the page does not show
 * (0.5.2: unregistered partnerships and groups of persons) is never searched by name; no user data, no internal id.
 * An English page asks in English with the English names the data gives; a registered Thai name stays as it is.
 */
import {LANG, englishName} from './shell/i18n.js';

const enc = encodeURIComponent;
export const googleAskURL = q => `https://www.google.com/search?q=${enc(q)}`;
export const mapsSearchURL = q => `https://www.google.com/maps/search/?api=1&query=${enc(q)}`;
export const streetViewURL = (lat, lon) => (Number.isFinite(lat) && Number.isFinite(lon)
  ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lon.toFixed(6)}` : '');

const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const join = (...parts) => clean(parts.filter(Boolean).join(' '));
/** A name the page shows: never the placeholder of an entity whose name is withheld. */
const shown = name => { const n = clean(name); return n && !/ไม่แสดงชื่อ/.test(n) ? n : ''; };

/**
 * ctx: {kind: 'country' | 'province' | 'area' | 'building' | 'company', province?, place?, name?, point?: {lat, lon}}
 * (`place` a district or subdistrict with its word, `name` a building or a juristic person) → [{id, label, href}].
 */
export function contextActions(ctx = {}, lang = LANG) {
  const e = lang === 'en';
  const N = s => (e ? englishName(clean(s)) : clean(s));
  const out = [];
  const add = (id, label, href) => { if (href) out.push({id, label, href}); };
  const ai = e ? 'Ask Google AI' : 'ถาม Google AI';
  const province = clean(ctx.province), place = clean(ctx.place), name = shown(ctx.name);
  const where = e ? [N(place), N(province)].filter(Boolean).join(', ') : join(place, province);
  if (ctx.kind === 'country') {
    add('ai', ai, googleAskURL(e ? 'Thailand: how many companies were newly registered and how many dissolved recently, which kinds of business are opening or closing most, and why?'
      : 'การจดทะเบียนนิติบุคคลตั้งใหม่และเลิกกิจการในประเทศไทยล่าสุดเป็นอย่างไร ธุรกิจประเภทไหนเปิดใหม่หรือเลิกมาก และเพราะอะไร'));
  } else if (ctx.kind === 'province' && province) {
    add('ai', ai, googleAskURL(e ? `${N(province)}, Thailand: are new company registrations rising or falling, which kinds of business are opening or closing most, and why?`
      : `การจดทะเบียนนิติบุคคลตั้งใหม่และเลิกกิจการในจังหวัด${province}ล่าสุดเพิ่มขึ้นหรือลดลง ธุรกิจประเภทไหนเปิดใหม่หรือเลิกมาก และเพราะอะไร`));
  } else if (ctx.kind === 'area' && place) {
    add('ai', ai, googleAskURL(e ? `Businesses in ${where}, Thailand: which kinds are opening or closing recently, and what projects or events explain it?`
      : `ธุรกิจใน${where} ล่าสุดมีประเภทไหนเปิดใหม่หรือเลิกมาก และมีโครงการหรือเหตุการณ์อะไรที่เกี่ยวข้อง`));
    add('maps', 'Google Maps', mapsSearchURL(join(place, province)));
  } else if (ctx.kind === 'building' && name) {
    add('ai', ai, googleAskURL(e ? `${name}${where ? ` (${where})` : ''}: which companies have their offices there, and what is the building known for?`
      : `${join(name, where ? `(${where})` : '')} มีบริษัทอะไรตั้งสำนักงานอยู่บ้าง และเป็นอาคารหรือสถานที่แบบไหน`));
    add('maps', 'Google Maps', mapsSearchURL(join(name, place, province)));
  } else if (ctx.kind === 'company' && name) {
    add('ai', ai, googleAskURL(e ? `${name}: what business does it do, how many branches does it have, and is there recent news of it expanding or closing branches?`
      : `${name} ทำธุรกิจอะไร มีสาขากี่แห่ง และมีข่าวขยายหรือปิดสาขาล่าสุดไหม`));
    add('maps', 'Google Maps', mapsSearchURL(name));
  }
  const p = ctx.point;
  if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon)) add('streetview', 'Street View', streetViewURL(p.lat, p.lon));
  return out;
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** The action bar (a pictogram and a short label each); '' when nothing applies. */
export function actionBar(ctx, lang = LANG) {
  const list = contextActions(ctx, lang);
  if (!list.length) return '';
  return `<div class="ask-bar" role="group" aria-label="${lang === 'en' ? 'Carry on in Google' : 'ค้นต่อใน Google'}">${list.map(a => `<a class="ask-link ask-${esc(a.id)}" href="${esc(a.href)}" target="_blank" rel="noopener noreferrer"><i class="pictogram pic-${a.id === 'ai' ? 'ai' : a.id === 'streetview' ? 'streetview' : 'maps'}" aria-hidden="true"></i><span>${esc(a.label)}</span></a>`).join('')}</div>`;
}
