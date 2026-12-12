#!/usr/bin/env node
/**
 * Layout audit of the side panel (0.2.1): every view of the page — the country, each of the 77 provinces under several
 * measures, and a sample of units (the longest name of every province and every k-th unit) — is opened in a real
 * browser and measured. A view fails when the panel or the page scrolls sideways, when an element leaves the panel or
 * its card, when text runs past its box, or when text is cut by an ellipsis. Folds (<details>) are opened first.
 *
 * Why: on a phone the long layer name “รถโดยสารระหว่างเมือง (บขส. · สถานีขนส่ง)” ran past its card and the whole sheet
 * slid sideways (owner, 2 Dec 2026 19:40, screenshot of Khon Kaen). A page-level check missed it because the sheet is
 * its own scroll box. Run before every release at 320, 360 and 393 px and on a desktop, in Thai and English; it must
 * report 0 issues.
 *
 *   npm start                                   # the page on http://127.0.0.1:4173/
 *   npm i --no-save playwright-core             # once; uses an installed Chrome
 *   node scripts/audit-panel-overflow.mjs '{"viewport":{"width":393,"height":740},"mobile":true,"lang":"th"}'
 *
 * Options (JSON): viewport, mobile, lang (th|en), measures (default ["type","l:intercity","p:gpp"]), unitMeasures
 * (default ["type"]), unitStep (default 97), out (default evidence/layout-audit-<lang>-<width>.json).
 * Environment: BASE (default http://127.0.0.1:4173/), CHROME (Chrome executable; default: Playwright's channel
 * "chrome"), MAPLIBRE_DIR (a local maplibre-gl/dist: serve MapLibre from it and stub the basemap, for machines without
 * network). Exit code: 0 clean · 1 issues found · 2 the page did not start.
 */
import {chromium} from 'playwright-core';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {dirname, join} from 'node:path';

const cfg = {measures: ['type', 'l:intercity', 'p:gpp'], unitMeasures: ['type'], unitStep: 97, lang: 'th', viewport: {width: 393, height: 740}, mobile: true, ...JSON.parse(process.argv[2] || '{}')};
const BASE = process.env.BASE || 'http://127.0.0.1:4173/';
const out = cfg.out || `evidence/layout-audit-${cfg.lang}-${cfg.viewport.width}.json`;
const launch = process.env.CHROME ? {executablePath: process.env.CHROME} : {channel: 'chrome'};
const browser = await chromium.launch({...launch, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const ctx = await browser.newContext({viewport: cfg.viewport, deviceScaleFactor: 1, isMobile: Boolean(cfg.mobile), hasTouch: Boolean(cfg.mobile)});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message.slice(0, 300)));
if (process.env.MAPLIBRE_DIR) {
  const js = readFileSync(join(process.env.MAPLIBRE_DIR, 'maplibre-gl.js'));
  const css = readFileSync(join(process.env.MAPLIBRE_DIR, 'maplibre-gl.css'));
  const cors = {'access-control-allow-origin': '*'};
  await page.route('https://unpkg.com/**', r => r.fulfill(r.request().url().endsWith('.css') ? {body: css, contentType: 'text/css', headers: cors} : {body: js, contentType: 'application/javascript', headers: cors}));
  await page.route('https://tiles.openfreemap.org/planet', r => r.fulfill({json: {tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/empty/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14, vector_layers: []}, headers: cors}));
  await page.route('https://tiles.openfreemap.org/empty/**', r => r.fulfill({status: 204, body: '', headers: cors}));
  await page.route('https://tiles.openfreemap.org/fonts/**', r => r.fulfill({status: 404, body: ''}));
}
await page.goto(BASE + (cfg.lang === 'en' ? '?lang=en' : ''), {waitUntil: 'domcontentloaded'});
try {
  await page.waitForFunction(() => window.__citymeter?.state?.index && document.getElementById('launch-status')?.hidden, null, {timeout: 60000});
} catch {
  console.error('The page did not start:', errors.join(' | '));
  await browser.close();
  process.exit(2);
}
await page.evaluate(() => {
  const desc = el => {
    const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${cls} «${(el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48)}»`;
  };
  const hidden = el => el.closest('.sr-only, svg, [hidden]');
  window.__auditPanel = () => {
    const panel = document.getElementById('panel');
    const view = document.getElementById('panel-view');
    const pr = view.getBoundingClientRect();
    const found = [];
    if (panel.scrollWidth > panel.clientWidth + 1) found.push({k: 'panel-scrolls-sideways', by: panel.scrollWidth - panel.clientWidth});
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) found.push({k: 'page-scrolls-sideways'});
    for (const el of view.querySelectorAll('*')) {
      if (hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const by = Math.max(r.right - pr.right, pr.left - r.left);
      if (by > 1.5) found.push({k: 'leaves-panel', el: desc(el), by: Math.round(by)});
      const cs = getComputedStyle(el);
      if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
        if (['hidden', 'clip'].includes(cs.overflowX) || cs.textOverflow === 'ellipsis') found.push({k: 'text-cut', el: desc(el), by: el.scrollWidth - el.clientWidth});
        else if (!['auto', 'scroll'].includes(cs.overflowX)) found.push({k: 'text-runs-past-box', el: desc(el), by: el.scrollWidth - el.clientWidth});
      }
    }
    for (const card of view.querySelectorAll('.li-hl, .li-kpi, .li-tile, .li-persona, .li-row, .li-mix li, .aha, .li-share, .chr-figure, .li-parts, .place-head, .bar-list li')) {
      if (hidden(card)) continue;
      const cr = card.getBoundingClientRect();
      for (const el of card.querySelectorAll('*')) {
        if (hidden(el)) continue;
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        const by = Math.max(r.right - cr.right, cr.left - r.left);
        if (by > 1.5) { found.push({k: 'leaves-card', card: desc(card), el: desc(el), by: Math.round(by)}); break; }
      }
    }
    return found;
  };
});
const index = await page.evaluate(() => {
  const s = window.__citymeter.state;
  const u = s.index.units;
  return {provinces: s.index.provinces.map(p => p.id), n: s.index.n, name: [...u.name], nameEn: [...u.nameEn], province: [...u.province]};
});
const units = new Set();
const byProvince = new Map();
for (let i = 0; i < index.n; i++) (byProvince.get(index.province[i]) || byProvince.set(index.province[i], []).get(index.province[i])).push(i);
for (const list of byProvince.values()) units.add([...list].sort((a, b) => index.name[b].length - index.name[a].length || (index.nameEn[b] || '').length - (index.nameEn[a] || '').length)[0]);
for (let i = 0; i < index.n; i += cfg.unitStep) units.add(i);
const views = [];
for (const m of cfg.measures) { views.push({level: 'country', m}); for (const p of index.provinces) views.push({level: 'province', id: p, m}); }
for (const m of cfg.unitMeasures) for (const i of units) views.push({level: 'unit', id: i, m});
const issues = [];
let measure = null;
for (const v of views) {
  if (v.m !== measure) { await page.evaluate(m => window.__citymeter.setMeasure(m), v.m); measure = v.m; }
  await page.evaluate(v => { const c = window.__citymeter; if (v.level === 'country') c.openCountry(); else if (v.level === 'province') c.openProvince(v.id); else c.openUnit(v.id); }, v);
  await page.waitForTimeout(60);
  await page.evaluate(() => document.querySelectorAll('#panel-view details').forEach(d => { d.open = true; }));
  for (const f of await page.evaluate(() => window.__auditPanel())) issues.push({view: `${v.level}:${v.id ?? ''}:${v.m}`, ...f});
}
await browser.close();
const report = {checkedAt: new Date().toISOString(), base: BASE, config: cfg, views: views.length, issues: issues.length, pageErrors: errors, found: issues.slice(0, 500)};
mkdirSync(dirname(out), {recursive: true});
writeFileSync(out, JSON.stringify(report, null, 1));
console.log(`layout audit ${cfg.lang} ${cfg.viewport.width}×${cfg.viewport.height}: ${views.length} views, ${issues.length} issues → ${out}`);
for (const f of issues.slice(0, 10)) console.log(`  ${f.view} ${f.k} ${f.card || ''} ${f.el || ''} ${f.by ?? ''}`);
process.exit(issues.length || errors.length ? 1 : 0);
