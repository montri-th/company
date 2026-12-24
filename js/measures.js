/**
 * CityMETER · Company — what the map and the panel read (`metric=`), the words of the page, and the provenance.
 *
 * The unit of this release (company-r1, the research sheet's 08_RELEASE_CONTRACT): one VAT establishment = a juristic
 * person's 13-digit taxpayer number + its 5-digit branch number in the Revenue Department's open list of VAT
 * registrants (the file of 13 Nov 2026). Branch 00000 is the head office; a juristic person is counted once, where its
 * head office is. Only VAT registrants that are not individuals are in the list (juristic persons, and since 0.5.2
 * the others): the page never calls it every company.
 *
 * Two families of measures, switched on the map (0.6.0); the switch drives the map, its labels, the finding, the
 * rankings and the charts of the panel:
 *
 *   trend  “เพิ่มหรือลด” — juristic persons registered and dissolved at the Department of Business Development, the latest
 *          12 months against the 12 before (js/trend-data.js). Every juristic person registered there, not only VAT
 *          registrants; read for the country, a province and a district (a subdistrict has years only).
 *     newChange  new registrations, change in percent                             delta (LDS, signed around 0)
 *     new12      new registrations in the latest 12 months                        count
 *     closed12   dissolutions in the latest 12 months                             count
 *   place  “มีกี่แห่ง” — VAT establishments in the file of 13 Nov 2026
 *     hq        head offices (juristic persons whose head office is here)            count
 *     br        branches (VAT establishments other than 00000)                        count
 *     est       all VAT establishments (head offices + branches)                     count
 *     hqMulti   head offices of juristic persons that have at least one branch      count
 */
import {LANG} from './shell/i18n.js';

const EN = LANG === 'en';
export const L = (th, en) => (EN ? en : th);
export const isEnglish = () => EN;

export const FAMILIES = Object.freeze([
  {key: 'trend', th: 'เพิ่มหรือลด', en: 'Up or down', titleTh: 'นิติบุคคลจดใหม่และเลิก 12 เดือนล่าสุดเทียบ 12 เดือนก่อน', titleEn: 'Juristic persons registered and dissolved, the latest 12 months against the 12 before'},
  {key: 'place', th: 'มีกี่แห่ง', en: 'How many', titleTh: 'สำนักงานใหญ่และสาขาที่จด VAT ณ ไฟล์ 13 พ.ย. 2569', titleEn: 'VAT-registered head offices and branches in the file of 13 Nov 2026'},
]);
export const MEASURES = Object.freeze([
  {key: 'newChange', family: 'trend', part: 'new', kind: 'change', scale: 'delta', th: 'จดใหม่ เพิ่มหรือลด', en: 'New registrations, change', unitTh: '%', unitEn: '%',
    noteTh: 'นิติบุคคลจดทะเบียนใหม่ 12 เดือนล่าสุด เทียบ 12 เดือนก่อน', noteEn: 'Juristic persons newly registered in the latest 12 months against the 12 before'},
  {key: 'new12', family: 'trend', part: 'new', kind: 'count', scale: 'count', th: 'จดใหม่ 12 เดือน', en: 'Registered in 12 months', unitTh: 'ราย', unitEn: 'juristic persons',
    noteTh: 'นิติบุคคลจดทะเบียนใหม่ใน 12 เดือนล่าสุด', noteEn: 'Juristic persons newly registered in the latest 12 months'},
  {key: 'closed12', family: 'trend', part: 'dissolved', kind: 'count', scale: 'count', th: 'เลิก 12 เดือน', en: 'Dissolved in 12 months', unitTh: 'ราย', unitEn: 'juristic persons',
    noteTh: 'นิติบุคคลจดทะเบียนเลิกใน 12 เดือนล่าสุดที่นับครบ', noteEn: 'Juristic persons whose dissolution was registered in the latest 12 months fully counted'},
  {key: 'hq', family: 'place', kind: 'count', scale: 'count', th: 'สำนักงานใหญ่', en: 'Head offices', unitTh: 'แห่ง', unitEn: 'head offices',
    noteTh: 'นิติบุคคลที่มีสำนักงานใหญ่ (สาขา 00000) ในพื้นที่', noteEn: 'Juristic persons whose head office (branch 00000) is here'},
  {key: 'br', family: 'place', kind: 'count', scale: 'count', th: 'สาขา', en: 'Branches', unitTh: 'แห่ง', unitEn: 'branches',
    noteTh: 'สถานประกอบการที่ไม่ใช่สำนักงานใหญ่ ของนิติบุคคลใดก็ได้', noteEn: 'Establishments other than a head office, of any juristic person'},
  {key: 'est', family: 'place', kind: 'count', scale: 'count', th: 'สถานประกอบการทั้งหมด', en: 'All establishments', unitTh: 'แห่ง', unitEn: 'establishments',
    noteTh: 'สำนักงานใหญ่และสาขาที่จด VAT ในพื้นที่', noteEn: 'VAT-registered head offices and branches here'},
  {key: 'hqMulti', family: 'place', kind: 'count', scale: 'count', th: 'สำนักงานใหญ่ของนิติบุคคลที่มีสาขา', en: 'Head offices with branches', unitTh: 'แห่ง', unitEn: 'head offices',
    noteTh: 'นิติบุคคลที่มีสถานประกอบการอย่างน้อย 2 แห่ง และสำนักงานใหญ่อยู่ในพื้นที่', noteEn: 'Juristic persons with two or more establishments whose head office is here'},
]);
/** The page opens on the direction of new registrations (0.6.0, the owner's choice); the counts of 0.5.x are one press away. */
export const DEFAULT_MEASURE = 'newChange';
/** The measure a family opens on, and the measure of the VAT counts when a view needs one while a trend measure is on. */
export const FAMILY_DEFAULT = Object.freeze({trend: 'newChange', place: 'hq'});
export const STOCK_MEASURE = 'hq';
export const isTrend = m => m?.family === 'trend';
export const familyOf = key => MEASURES.find(m => m.key === key)?.family || 'place';
export const measureOf = key => MEASURES.find(m => m.key === key) || MEASURES.find(m => m.key === DEFAULT_MEASURE);
export const nameOf = m => L(m.th, m.en);
export const unitWord = m => L(m.unitTh, m.unitEn);

/** Legal forms in the order of data/index.json `forms` (the RD list's legal-form word in the name). */
export const FORMS = Object.freeze([
  {key: 'company_limited', th: 'บริษัทจำกัด', en: 'Limited companies', series: 1},
  {key: 'public_company_limited', th: 'บริษัทมหาชนจำกัด', en: 'Public limited companies', series: 2},
  {key: 'limited_partnership', th: 'ห้างหุ้นส่วนจำกัด', en: 'Limited partnerships', series: 3},
  {key: 'registered_ordinary_partnership', th: 'ห้างหุ้นส่วนสามัญนิติบุคคล', en: 'Registered ordinary partnerships', series: 4},
]);
/** 0.5.2 (company-r5): VAT registrants outside the four DBD forms — RD-assigned numbers (joint ventures, cooperatives,
 * state enterprises, government units, associations, foundations, unregistered partnerships and groups of persons),
 * foreign branches; counted apart, never inside a DBD form. */
export const OTHER_FORM = Object.freeze({key: 'other', th: 'อื่น ๆ (ไม่ใช่ 4 รูปแบบของกรมพัฒนาธุรกิจการค้า)', en: 'Others (not one of the four DBD forms)', series: 5});

/** The four parts of every provenance line (dataset · source · date · boundary). */
export const PROVENANCE = Object.freeze({
  dataset: () => L('research.TH.company · ทะเบียนวิจัย CityMETER Company (รุ่น company-r6)', 'research.TH.company · CityMETER Company research sheet (release company-r6)'),
  source: () => L('กรมสรรพากร · รายชื่อผู้ประกอบการจดทะเบียนภาษีมูลค่าเพิ่ม (data.rd.go.th)', 'Revenue Department · list of VAT registrants (data.rd.go.th)'),
  date: () => L('ไฟล์ 13 พ.ย. 2569', 'file of 13 Nov 2026'),
  boundary: () => L('ขอบจังหวัด อำเภอ/เขต ตำบล/แขวงของ CityMETER', 'CityMETER province, district and subdistrict outlines'),
});
export const SCOPE_NOTE = () => L('นับเฉพาะนิติบุคคลและผู้ประกอบการอื่นที่จด VAT ไม่รวมบุคคลธรรมดา และไม่ใช่นิติบุคคลทั้งหมด',
  'Only juristic persons and other VAT registrants that are not individuals — not every juristic person');
/**
 * The provenance of the registrations and dissolutions (0.6.0, the trend family): the same four parts. `period` is the
 * span of the months read and `compiled` the month the files were put together (both from the trend file).
 */
export const TREND_PROVENANCE = Object.freeze({
  dataset: () => L('research.TH.company · ทะเบียนวิจัย CityMETER Company', 'research.TH.company · CityMETER Company research sheet'),
  source: () => L('กรมพัฒนาธุรกิจการค้า · รายการจดทะเบียนจัดตั้งและจดทะเบียนเลิกรายเดือน (data.go.th · opendata.dbd.go.th)',
    'Department of Business Development · monthly files of registrations and dissolutions (data.go.th · opendata.dbd.go.th)'),
  date: (period, compiled) => L(`${period}${compiled ? ` รวบรวม ${compiled}` : ''}`, `${period}${compiled ? `, compiled ${compiled}` : ''}`),
  boundary: () => L('ขอบจังหวัดและอำเภอ/เขตของ CityMETER · นับตามที่ตั้งสำนักงานใหญ่ตอนจด', 'CityMETER province and district outlines · by the head office’s location at registration'),
});
/** Said wherever a registration or a dissolution is counted: they are not the VAT registrants of the other family. */
export const TREND_SCOPE_NOTE = () => L('นับทุกนิติบุคคลที่จดกับกรมพัฒนาธุรกิจการค้า ไม่เฉพาะที่จด VAT', 'Every juristic person registered at the Department of Business Development, not only VAT registrants');
