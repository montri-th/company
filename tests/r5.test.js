/** 0.5.2 · company-r4 and company-r5: banks and VAT registrants outside the four DBD forms; no natural person's name. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {readJSON, ROOT} from './helpers.js';

// the rule of company-r5 (DATA_METHOD.md §14): a personal title, a married couple or names joined by “และ” stay out
const TITLE = /(?:^|[\s(,]|โดย|และ)(?:นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|จ\.ส\.[อทต]\.|ส\.[อทต]\.|ร\.[อทต]\.|พ\.[อทต]\.|พล\.[อทต]\.|ร\.ต\.[อทต]\.|พ\.ต\.[อทต]\.|ด\.ต\.|ส\.ต\.[อทต]\.)(?!จ้าง|หน้า|ทุน|ทะเบียน|กสมาคม|กเทศมนตรี|อำเภอ|ช่าง)\s?[ก-ฮเ-ไ]/i;
const HIDDEN = new Set(['ห้างหุ้นส่วนสามัญ (ไม่แสดงชื่อ)', 'คณะบุคคล (ไม่แสดงชื่อ)']);

test('the release counts the added rows: 1,047,140 establishments of 773,315 entities; 115 without a VAT date', () => {
  const m = readJSON('data/lists/meta.json');
  assert.equal(m.release, 'company-r6');
  assert.equal(m.counts.rows, 1027302 + 3069 + 16769);
  assert.equal(m.counts.juristic, 761276 + 9 + 12030);
  assert.equal(m.counts.noVatDate, 1 + 114);
  const index = readJSON('data/index.json');
  assert.equal(index.meta.release, 'company-r6');
  assert.deepEqual(index.national.unassigned, {province: 1 + 114, district: 2 + 114, subdistrict: 4393 + 5 + 114 + 111});  // company-r6: 8 of r5's 119 placed in their subdistricts
});

test('entities outside the four forms keep their whole name (f 14); no added name shows a person; unregistered partnerships and groups of persons show no name', () => {
  let other = 0, hidden = 0, personal = 0;
  for (const f of readdirSync(join(ROOT, 'data/lists/a')).filter(x => x.endsWith('.json'))) {
    for (const [, text, fv] of readJSON(`data/lists/a/${f}`).jp) {
      if (fv !== 4 && fv !== 14) continue;
      other++;
      if (HIDDEN.has(text)) hidden++;
      else if (TITLE.test(text)) personal++;
      assert.ok(!/คู่สมรส/.test(text), f);
    }
  }
  assert.ok(other > 12030, `entries ${other}`);
  assert.ok(hidden >= 4500, `hidden ${hidden}`);
  assert.equal(personal, 0);
});

test('company-r6 places the eight rows whose RD address names a subdistrict that had no rows (owner 2026-12-14 19:59)', () => {
  const index = readJSON('data/index.json'), D = index.districts, U = index.units;
  const est = code => U.est[U.code.indexOf(code)];
  const placed = {'850207': 1, '420805': 2, '210704': 1, '501606': 1, '490305': 1, '140515': 1, '950205': 1};
  for (const [code, n] of Object.entries(placed)) assert.equal(est(code), n, code);
  for (const code of ['1405', '2107', '4208', '4903', '5016', '8502', '9502']) assert.equal(D.nosub[D.code.indexOf(code)], 0, code);
  assert.equal(D.nosub[D.code.indexOf('4016')], 1);
});

