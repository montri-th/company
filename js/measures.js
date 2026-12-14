/**
 * CityMETER · Company — what the map and the panel read (`?m=`), the words of the page, and the provenance.
 *
 * The unit of this release (company-r1, the research sheet's 08_RELEASE_CONTRACT): one VAT establishment = a juristic
 * person's 13-digit taxpayer number + its 5-digit branch number in the Revenue Department's open list of VAT
 * registrants (the file of 13 Nov 2026). Branch 00000 is the head office; a juristic person is counted once, where its
 * head office is. Only VAT registrants that are not individuals are in the list (juristic persons, and since 0.5.2
 * the others): the page never calls it every company.
 *
 *   hq        head offices (juristic persons whose head office is here)            count
 *   br        branches (VAT establishments other than 00000)                        count
 *   est       all VAT establishments (head offices + branches)                     count
 *   hqMulti   head offices of juristic persons that have at least one branch      count
 */
import {LANG} from './shell/i18n.js';

const EN = LANG === 'en';
export const L = (th, en) => (EN ? en : th);
export const isEnglish = () => EN;

export const MEASURES = Object.freeze([
  {key: 'hq', th: 'สำนักงานใหญ่', en: 'Head offices', unitTh: 'แห่ง', unitEn: 'head offices',
    noteTh: 'นิติบุคคลที่มีสำนักงานใหญ่ (สาขา 00000) ในพื้นที่', noteEn: 'Juristic persons whose head office (branch 00000) is here'},
  {key: 'br', th: 'สาขา', en: 'Branches', unitTh: 'แห่ง', unitEn: 'branches',
    noteTh: 'สถานประกอบการที่ไม่ใช่สำนักงานใหญ่ ของนิติบุคคลใดก็ได้', noteEn: 'Establishments other than a head office, of any juristic person'},
  {key: 'est', th: 'สถานประกอบการทั้งหมด', en: 'All establishments', unitTh: 'แห่ง', unitEn: 'establishments',
    noteTh: 'สำนักงานใหญ่และสาขาที่จด VAT ในพื้นที่', noteEn: 'VAT-registered head offices and branches here'},
  {key: 'hqMulti', th: 'สำนักงานใหญ่ของนิติบุคคลที่มีสาขา', en: 'Head offices with branches', unitTh: 'แห่ง', unitEn: 'head offices',
    noteTh: 'นิติบุคคลที่มีสถานประกอบการอย่างน้อย 2 แห่ง และสำนักงานใหญ่อยู่ในพื้นที่', noteEn: 'Juristic persons with two or more establishments whose head office is here'},
]);
export const DEFAULT_MEASURE = 'hq';
export const measureOf = key => MEASURES.find(m => m.key === key) || MEASURES[0];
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
  dataset: () => L('research.TH.company · ทะเบียนวิจัย CityMETER Company (รุ่น company-r5)', 'research.TH.company · CityMETER Company research sheet (release company-r5)'),
  source: () => L('กรมสรรพากร · รายชื่อผู้ประกอบการจดทะเบียนภาษีมูลค่าเพิ่ม (data.rd.go.th)', 'Revenue Department · list of VAT registrants (data.rd.go.th)'),
  date: () => L('ไฟล์ 13 พ.ย. 2569', 'file of 13 Nov 2026'),
  boundary: () => L('ขอบจังหวัด อำเภอ/เขต ตำบล/แขวงของ CityMETER', 'CityMETER province, district and subdistrict outlines'),
});
export const SCOPE_NOTE = () => L('นับเฉพาะนิติบุคคลและผู้ประกอบการอื่นที่จด VAT ไม่รวมบุคคลธรรมดา และไม่ใช่นิติบุคคลทั้งหมด',
  'Only juristic persons and other VAT registrants that are not individuals — not every juristic person');
