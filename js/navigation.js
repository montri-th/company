/**
 * CityMETER · Company — this demo's navigation on the shared header code: the titles of its controls and its pictogram subset. The
 * nav-7 glyphs and the help dialog are js/shell/navigation.js, the dataset picker js/shell/header.js
 * (citymeter-shell: edit those in every repository at once, js/shell/manifest.json).
 */
import {installNavigation, NAV_GLYPHS, NAV_ICON_CONTRACT} from './shell/navigation.js';
import {installHeader} from './shell/header.js';

export {NAV_GLYPHS, NAV_ICON_CONTRACT};

/**
 * Pictograms (test exception approved by the owner 2026-10-22 for the Luxury Brands demo; the font is the Hotel subset,
 * byte for byte, as in CityMETER · Tourism). Company adds no glyph and draws none in its panels: the
 * contract stays so the shared header can probe the font the same way on every demo. No star glyph.
 */
export const PICTOGRAM_CONTRACT = Object.freeze({
  family: 'LDS Material Symbols Rounded Pictogram',
  file: 'assets/icons/material-pictogram-300.woff2', bytes: 3540,
  sha256: '0e68b6b0207bf62a5c592dba7dfb5149dceb951e5548c931289192cb1244f52b',
  manifest: 'assets/icons/material-pictogram-300.json',
  axes: Object.freeze({FILL: 0, wght: 300, GRAD: 0, opsz: 24}),
  glyphs: Object.freeze({area: '\uE55B', province: '\uE7F1', segment: '\uE72C', venue: '\uE54C', ai: '\uE65F', streetview: '\uE56E', maps: '\uE0C8', building: '\uEA40',
    hotel: '\uE53A', rooms: '\uEFDF', rail: '\uE570', meeting: '\uF233', price: '\uEF63', chain: '\uE97A', compare: '\uE915',
    sea: '\uE176', elevation: '\uE564', relief: '\uEA16', forest: '\uEA99',
    rank: '\uF20C', date: '\uE878', distance: '\uE41C', construction: '\uEA3C', dataset: '\uF20E'}),
  status: 'test exception to LDS nav-7 (owner 2026-10-22; action and building glyphs 2026-10-29; hotel glyphs 2026-11-01; terrain glyphs 2026-11-01; rank, date, distance, construction and dataset glyphs 2026-11-01 for short copy)',
  fallback: 'Text labels carry the meaning; pictograms stay hidden until the font has loaded.',
});
const TITLES = {
  'fit-map': 'ปรับแผนที่ให้เห็นพื้นที่ที่เปิดอยู่ทั้งหมด',
  'country-map': 'ดูทั้งประเทศรายจังหวัด',
  'toggle-3d': 'สลับมุมมองเอียง 3 มิติ / 2 มิติ',
  'mobile-panel': 'เปิดแผงข้อมูล',
  'close-mobile-panel': 'กลับไปแผนที่',
  'sheet-back': 'กลับไปหน้าก่อน',
  'open-help': 'เปิดวิธีใช้',
  'open-help-sheet': 'เปิดวิธีใช้',
  'open-table': 'เปิดตารางของสิ่งที่แผนที่แสดง',
  'toggle-insights': 'เปิดหรือย่อกราฟเปรียบเทียบทุกพื้นที่ที่แผนที่ระบายสี',
  'toggle-table': 'ปิดตารางและกลับไปแผนที่',
  'search': 'ค้นหาพื้นที่ หรือชื่อหรือเลข 13 หลักของนิติบุคคล',
  'measure': 'เลือกตัววัดที่แผนที่และแผงข้อมูลใช้',
  'prev-page': 'ดูหน้าก่อนหน้าของตาราง',
  'next-page': 'ดูหน้าถัดไปของตาราง',
};

if (typeof document !== 'undefined') {
  installNavigation({titles: TITLES, pictogramProbe: PICTOGRAM_CONTRACT.glyphs.area});
  installHeader();
}
