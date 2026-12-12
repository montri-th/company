/** One release identity: one cache tag on every entry and module, one product version, noindex and the group. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {readText, readJSON, ROOT} from './helpers.js';

test('one cache tag ?v=YYYYMMDD-rN on every entry of index.html and on every module of the import map', () => {
  const html = readText('index.html');
  const tags = new Set([...html.matchAll(/\?v=(\d{8}-r\d+)/g)].map(m => m[1]));
  assert.equal(tags.size, 1, [...tags].join(', '));
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const modules = [...readdirSync(join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => `./js/${f}`),
    ...readdirSync(join(ROOT, 'js/shell')).filter(f => f.endsWith('.js') && f !== 'launch.js').map(f => `./js/shell/${f}`),
    // 0.4.0: earcut (the x-ray's roofs, js/shell/venue-xray.js), vendored as the family does
    ...readdirSync(join(ROOT, 'js/vendor')).filter(f => f.endsWith('.js')).map(f => `./js/vendor/${f}`)].sort();
  assert.deepEqual(Object.keys(map).sort(), modules);
});

test('one product version: package.json = design-intent.json = the handoff; the brief carries the cache tag of index.html', () => {
  const v = readJSON('package.json').version;
  assert.equal(readJSON('design-intent.json').productVersion, v);
  const brief = readJSON('handoff/product-brief.json');
  assert.equal(brief.productVersion, v);
  const tag = readText('index.html').match(/\?v=(\d{8}-r\d+)/)[1];
  assert.equal(brief.releaseTag, tag);
});

test('discovery and group: noindex on the page, the panel eyebrow is the owner-confirmed group (Location)', () => {
  const html = readText('index.html');
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /CITYMETER · LOCATION/);
  assert.match(html, /<meta name="citymeter:languages" content="th en">/);
});
