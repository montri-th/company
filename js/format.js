/** CityMETER · Administrative Area — text formatting shared by the panel modules (pure). */
import {isEnglish} from './measures.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const LOCALE = () => (isEnglish() ? 'en-GB' : 'th-TH');
export const num = (v, digits = 0) => (Number.isFinite(v) ? new Intl.NumberFormat(LOCALE(), {maximumFractionDigits: digits, minimumFractionDigits: 0}).format(v) : '—');
export const pct = (v, digits = 1) => (Number.isFinite(v) ? `${new Intl.NumberFormat(LOCALE(), {maximumFractionDigits: digits, minimumFractionDigits: digits}).format(v)}%` : '—');
export const signed = (v, digits = 2) => (Number.isFinite(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${new Intl.NumberFormat(LOCALE(), {maximumFractionDigits: digits, minimumFractionDigits: digits}).format(Math.abs(v))}` : '—');
/** A large figure in short words. Thai keeps ล้าน (the unit Thai statistics print) up to ล้านล้าน; English steps through
 *  million, billion and trillion. Below a million the full number is printed: 348,123, never “34.8 หมื่น”. */
export function compact(v) {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  const short = (d, word) => `${num(v / d, a / d >= 100 ? 0 : a / d >= 10 ? 1 : 2)} ${word}`;
  if (isEnglish()) {
    if (a >= 1e12) return short(1e12, 'trillion');
    if (a >= 1e9) return short(1e9, 'billion');
    if (a >= 1e6) return short(1e6, 'million');
    return num(v);
  }
  if (a >= 1e12) return short(1e12, 'ล้านล้าน');
  if (a >= 1e6) return `${num(v / 1e6, a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2)} ล้าน`;
  return num(v);
}

/** The English counting word for one item: 1 place, 2 places (Thai counting words do not change). */
const SINGULAR = {'points of sale': 'point of sale', branches: 'branch', facilities: 'facility', pharmacies: 'pharmacy', people: 'person', rai: 'rai', km: 'km'};
export const singular = word => SINGULAR[word] || String(word || '').replace(/s$/, '');
export const countWord = (th, en, n) => (isEnglish() ? (n === 1 ? singular(en) : en) : th);

/** A name that ends in a bracket or a Latin word takes a space before the Thai word that follows it:
 *  “สถานี BRT ที่นับได้”, “(รฟท.) ที่นับได้” — Thai words otherwise run on without one. */
export const tg = name => (/[)A-Za-z0-9.]$/.test(String(name ?? '')) ? `${name} ` : String(name ?? ''));
