/**
 * CityMETER · Company — the names a reader of this page may type (js/shell/finder.js lists them and opens what they name).
 * A company with many places by its registered name, or a building with many companies in it.
 */
export const SEARCH_KINDS = Object.freeze([{id: 'company', auto: true}, {id: 'building'}]);
export const SEARCH_HEADS = Object.freeze([['บริษัท', 'บจก.', 'บจ.', 'บมจ.'], ['ห้างหุ้นส่วนจำกัด', 'หจก.'], ['ธนาคาร', 'ธ.'], 'อาคาร']);
/** Any juristic person of the register by the start of its name or its 13 digits: the page's own list answers that. */
export const SEARCH_WORDS = text => `ค้นนิติบุคคลที่ขึ้นต้นด้วย “${text}”`;
export const SEARCH_WORDS_EN = text => `Find juristic persons whose registered name begins with “${text}”`;
export const SEARCH_HINT = 'ลองชื่อบริษัท อาคาร แขวง/ตำบล เขต/อำเภอ หรือจังหวัด';
/** “บริษัท ซีพี ออลล์ จำกัด (มหาชน)” → “ซีพี ออลล์”: the name most people type. */
const short = name => String(name || '').replace(/^(บริษัท|ห้างหุ้นส่วนจำกัด|ห้างหุ้นส่วนสามัญนิติบุคคล)\s*/, '').replace(/\s*(จำกัด)?\s*(\(มหาชน\))?\s*$/, '').trim();

export function* searchEntries({companies = [], buildings = []}) {
  for (const c of companies) yield {id: c.id, kind: 'company', name: c.n, aka: [short(c.n)].filter(x => x && x !== c.n), codes: [c.id], n: c.est, provinces: (c.p || []).map(x => x[0]), weight: c.est || 0};
  for (const b of buildings) yield {id: b.id, kind: 'building', name: b.name, nameEn: b.nameEn || undefined, aka: (b.venues || []).flatMap(v => [v.name, v.nameEn]).filter(x => x && x !== b.name), n: b.est, weight: b.est || 0, at: [b.lon, b.lat]};
}

export function searchNote(entry) {
  return entry.kind === 'company' ? ['นิติบุคคล', `${Number(entry.n).toLocaleString('en-US')} แห่ง`].join(' · ') : ['อาคาร', `${Number(entry.n).toLocaleString('en-US')} สถานประกอบการ`].join(' · ');
}

/** The address a name opens, in the shared grammar (js/shell/url.js). */
export const searchAddress = entry => (entry.kind === 'company' ? `n=company:${encodeURIComponent(entry.id)}` : `e=building:${encodeURIComponent(entry.id)}`);

/** The files the names come from, and how they are read, for the pictures and titles of shared links. */
export const SEARCH_FILES = Object.freeze({companies: 'data/companies.json', buildings: 'data/buildings.json'});
export const searchContext = f => ({companies: f.companies.companies, buildings: f.buildings.buildings});
