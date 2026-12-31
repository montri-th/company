/** OpenStreetMap's buildings do not wait for CityMETER's (js/massing.js, js/shell/building-units.js inTime). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('the building pass draws what has come in time, and once more when the rest is there', () => {
  const code = readFileSync(new URL('../js/massing.js', import.meta.url), 'utf8');
  assert.match(code, /inTime\(plan\.requests\.map\(q => loadCmTile\(q\)/); assert.match(code, /if \(late\) rest\.then\(/); assert.doesNotMatch(code, /Promise\.all\(plan\.requests/);
});
