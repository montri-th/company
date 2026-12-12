/**
 * CityMETER · Company · page language (citymeter-shell, js/shell/i18n.js). js/app.js imports this module first, so an
 * English page is translated before anything renders. The fixed words of the page are in js/lang-en.js; sentences
 * built from data are written in English where they are built (js/measures.js L(), js/panel.js). Names come from the
 * data's own English (CityMETER production base info) and are never translated here; a district or subdistrict without
 * an English name and every juristic person's name stay Thai (marked lang="th" where they stand alone).
 */
import {LANG, registerDictionary, registerNames, keepThai, startTranslation} from './shell/i18n.js';
import COMPANY_EN from './lang-en.js';

if (LANG === 'en') {
  registerDictionary(COMPANY_EN);
  startTranslation();
  const note = () => {
    const intro = document.querySelector('.usage-dialog .help-intro');
    if (!intro || document.getElementById('draft-english-note')) return;
    const p = document.createElement('p');
    p.id = 'draft-english-note';
    p.className = 'help-intro';
    p.textContent = 'English is a draft translation from the Thai. Juristic persons keep their registered Thai names, and districts or subdistricts without an English name in CityMETER stay in Thai; the product statement is in Thai.';
    intro.after(p);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', note, {once: true}); else note();
}

/** Register the English the data carries (index = js/model.js decodeIndex). */
export function registerDataNames(index) {
  if (LANG !== 'en' || !index) return;
  const pairs = [], thai = [];
  for (const p of index.provinces) if (p.en) pairs.push([p.th, p.en], [`จังหวัด${p.th}`, p.en]);
  for (const d of index.districts) {
    if (d.en) pairs.push([d.th, d.en], [`${d.p === 'BKK' ? 'เขต' : 'อำเภอ'}${d.th}`, `${d.en} District`]);
    else thai.push(d.th, `${d.p === 'BKK' ? 'เขต' : 'อำเภอ'}${d.th}`);
  }
  const u = index.units;
  for (let i = 0; i < index.n; i++) {
    if (u.en[i]) pairs.push([u.th[i], u.en[i]]);
    else thai.push(u.th[i]);
  }
  registerNames(pairs);
  keepThai(thai);
}

/** Names with no English source that stand alone in the title, the announcement or a crumb on an English page:
 * juristic persons (the VAT list is Thai only) and buildings without an English name stay Thai and count as kept. */
export function keepDataNames(list) {
  if (LANG !== 'en' || !list?.length) return;
  keepThai(list);
}
