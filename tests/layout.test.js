/** Layout guards (0.2.1): the rules that keep long words inside their cards and the panel one column wide. The full
 *  check is a browser run of scripts/audit-panel-overflow.mjs at 320, 360 and 393 px and on a desktop (0 issues);
 *  these static checks only stop the same mistakes from coming back unnoticed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readText} from './helpers.js';
import {tg, countWord, singular} from '../js/format.js';

const css = readText('styles.css');
const rule = selector => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `rule ${selector}`);
  return css.slice(at, css.indexOf('}', at));
};

test('cards wrap their words: buttons default to nowrap, so the cards that are buttons say otherwise', () => {
  assert.match(css, /^button \{[^}]*white-space: nowrap/m, 'the family default this guards against');
  for (const selector of ['.li-hl', '.li-row', '.bar-row']) assert.match(rule(selector), /white-space: normal/, selector);
  assert.match(rule('.li-hl-name'), /overflow-wrap: anywhere/);
  assert.doesNotMatch(rule('.li-hl-rank'), /white-space: nowrap/, 'the rank line may wrap under its meter');
  assert.doesNotMatch(rule('.bar-list .bar-name'), /text-overflow: ellipsis/, 'names wrap, they are not cut');
  // 0.3.0: the concentration cards carry longer lines than a highlight's rank; the fold's chevron stays in its summary
  assert.match(rule('.li-conc-grid .li-hl-value, .li-conc-grid .li-hl-rank > span'), /white-space: normal; overflow-wrap: anywhere/);
  assert.match(rule('.li-mix-more > summary'), /padding-inline-end: 4px/);
});

test('the panel is one shrinkable column, and cards inside it are too', () => {
  assert.match(rule('.panel-view'), /grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(rule('.li-kpi'), /grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(rule('.li-tile-top'), /flex-wrap: wrap/);
  assert.match(rule('.li-meter'), /flex-wrap: wrap/);
  assert.match(css, /@media \(max-width: 360px\) \{\s*\.metrics\.compact, \.metrics\.compact:has\(> \.metric:nth-child\(4\)\) \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/, 'four figures take two rows on small phones');
});

test('tables fit a phone: no 820 px floor, row names wrap and scroll with their row', () => {
  assert.match(css, /^table \{[^}]*min-width: 820px/m, 'the family default this overrides');
  assert.match(css, /#results table, \.layer-table \{ min-width: 0; \}/);
  assert.match(rule('#results tbody th[scope="row"]'), /position: static[^}]*white-space: normal/);
  assert.match(rule('.layer-table th'), /white-space: normal/);
});

test('words: a bracketed or Latin name takes a space before Thai, one item takes the singular', () => {
  assert.equal(`${tg('รถไฟทางไกล (รฟท.)')}ที่นับได้`, 'รถไฟทางไกล (รฟท.) ที่นับได้');
  assert.equal(`${tg('สถานี BRT')}ที่นับได้`, 'สถานี BRT ที่นับได้');
  assert.equal(`${tg('อบต.')}ทั้งประเทศ`, 'อบต. ทั้งประเทศ');
  assert.equal(`${tg('ร้านอาหาร')}ที่นับได้`, 'ร้านอาหารที่นับได้');
  assert.equal(countWord('แห่ง', 'places', 1), 'แห่ง', 'Thai counting words do not change');
  assert.equal(singular('permits'), 'permit');
});

test('the map keeps Thailand on screen: a view that leaves it eases back by the shortest move', async () => {
  const {thailandShift, LIMIT, MIN_ZOOM} = await import('../js/bounds.js');
  assert.ok(MIN_ZOOM >= 3 && MIN_ZOOM <= 5, 'the zoom stops at the region');
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);
  assert.deepEqual(thailandShift({west: 98, south: 12, east: 102, north: 15}), [0, 0], 'inside: no move');
  assert.deepEqual(thailandShift({west: 80, south: -20, east: 125, north: 40}), [0, 0], 'Thailand inside a wide view: no move');
  const [dx, dy] = thailandShift({west: 110, south: 12, east: 114, north: 15});
  near(dx, LIMIT.east - 2.4 - 110);
  near(dy, 0);
  const [, dy2] = thailandShift({west: 99, south: 25, east: 103, north: 29});
  near(dy2, LIMIT.north - 2.4 - 25);
  const [dx3] = thailandShift({west: 90, south: 10, east: 94, north: 14});
  near(dx3, LIMIT.west + 2.4 - 94);
  // the check follows only the reader's own moves and runs outside MapLibre's event (an ease started inside `moveend`
  // while MapLibre stops another one broke the render loop in the 0.3.0 audit)
  const app = readText('js/app.js');
  assert.match(app, /function keepThailandInView\(e\) \{\s*if \(!e\?\.originalEvent\) return;[\s\S]*?setTimeout\(\(\) => \{/);
  assert.match(app, /renderWorldCopies: false/);
});

test('the map credit stays readable on a phone: its live height lifts the dock, a folded credit lets it drop (0.1.1)', () => {
  // On citymeter.pages.dev at 393 px (0.1.0) the dock stood over the first line of the two-line credit: the stylesheet
  // fell back to 32 px because nothing measured it. A browser run at 393, 360 and 320 px found no overlap after the fix.
  const app = readText('js/app.js');
  assert.match(app, /function trackAttribution\(map\) \{[\s\S]*?const box = el\.getBoundingClientRect\(\);[\s\S]*?setProperty\('--attrib-height', `\$\{Math\.ceil\(box\.height\) \+ 10\}px`\)/);
  assert.match(app, /const folded = el\.classList\.contains\('maplibregl-compact'\) && !el\.classList\.contains\('maplibregl-compact-show'\);[\s\S]*?classList\.toggle\('is-attrib-compact', folded\)/);
  assert.match(app, /new MutationObserver\(schedule\)\.observe\(el, \{attributes: true, attributeFilter: \['class'\]\}\)/, 'folding the credit changes a class, not a size');
  assert.match(app, /state\.attribObserver = trackAttribution\(map\);/, 'initMap measures the credit');
  assert.match(css, /\.map-dock \{ position: absolute;[^}]*bottom: calc\(var\(--bottom-panel-height\) \+ var\(--attrib-height, 32px\) \+ 4px\)/);
  assert.match(css, /\.map-panel\.is-attrib-compact \.map-dock \{ right: 46px; bottom: calc\(var\(--bottom-panel-height\) \+ 8px\); \}/);

  // wider than a phone: legend and status above the open credit where the two cannot sit side by side
  assert.match(app, /classList\.toggle\('is-legend-lifted', !mobilePortrait\(\) && !folded && box\.width > 0 && \(clash\(legend\) \|\| clash\(status\)\)\)/);
  assert.match(css, /\.map-panel\.is-legend-lifted \.map-status \{ bottom: calc\(var\(--bottom-panel-height\) \+ var\(--attrib-height, 32px\) \+ 4px\); \}/);
  assert.match(css, /\.map-panel\.is-legend-lifted \.map-legend \{ bottom: calc\(var\(--bottom-panel-height\) \+ var\(--attrib-height, 32px\) \+ 30px\); \}/);
});
