#!/usr/bin/env python3
"""data/buildings.json — the buildings and sites of the research sheet's building links, each with the VAT establishments
registered at its address, drawn in 3D (0.2.0: 37_BUILDING_LINKS; 0.3.0: with 40_BUILDING_LINKS_R2).

Owner 2026-12-12 23:11, VERBATIM: "ทำเลย ช่วย map กับ อาคารสำนักงาน, venue, shopping center, hospital หรือ อื่นๆด้วย".

  python3 scripts/build/buildings.py --links <master export.xlsx> --links2 <company-r2 companion export.xlsx> \
      --venues build/venues-all.json --names vat_coded.tsv --probe build/footprint-probe-r2.json --probe-date YYYY-MM-DD

  --links     tab 37_BUILDING_LINKS (company-r1)
  --links2    tab 40_BUILDING_LINKS_R2 (company-r2)
  --venues    scripts/build/venues.py: each venue's point, names, kind and page in its own demo, at a pinned commit
  --names     the juristic persons' registered names (vat_coded.tsv from load_vat2.py)
  --probe     scripts/build/footprints.py: the CityMETER Building V4 pieces within 40 m of each venue point (production
              API building/detailMvt, version V4)

Shapes (0.4.0, owner 2026-12-13 00:47: draw buildings as Office and Hospital do): the page draws no shape of its own.
The family's massing (js/massing.js) draws the city's buildings round the open place, OpenStreetMap or CityMETER
Building V4 per CityMETER unit, and the open place is the building its point falls in — every piece of it — or, when its
own demo has a research site, every building at the site's points (`pts`), or the buildings inside the outline of an
industrial estate or a campus (`area`); without one, the building nearest its point within 300 m, as in its demo.
This file keeps the points: the venue point, the site points and the outline. The probe (scripts/build/footprints.py)
only groups venues whose points fall in the same CityMETER piece into one place (CentralWorld and its office tower).
"""
import argparse, collections, hashlib, json
from pathlib import Path

import openpyxl

ap = argparse.ArgumentParser()
ap.add_argument('--links', required=True); ap.add_argument('--links2', required=True)
ap.add_argument('--venues', required=True); ap.add_argument('--names', required=True)
ap.add_argument('--probe', required=True); ap.add_argument('--out', default='data/buildings.json')
ap.add_argument('--probe-date', required=True)
a = ap.parse_args()

def rows(path, tab):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    it = wb[tab].iter_rows(values_only=True); head = next(it)
    return [dict(zip(head, r)) for r in it if r and r[0]]

TABS = [('company-r1', '37_BUILDING_LINKS', a.links), ('company-r2', '40_BUILDING_LINKS_R2', a.links2)]
tab_rows = {rel: rows(path, tab) for rel, tab, path in TABS}
links = [l for rel, _, _ in TABS for l in tab_rows[rel]]
key = lambda l: (str(l['juristic_id']).zfill(13), str(l['vat_branch_no']).zfill(5))
need = {key(l) for l in links}
names = {}
with open(a.names, encoding='utf-8') as f:
    for line in f:
        c = line.rstrip('\n').split('\t')
        if (c[0], c[1]) in need: names[(c[0], c[1])] = c[2]

V = json.load(open(a.venues))
vinfo = {(v['ds'], v['id']): v for v in V['venues']}
probe = {r['id']: r for r in json.load(open(a.probe))}

def point_in_piece(cands):
    inside = sorted((c for c in cands if c['d'] == 0), key=lambda c: c['area'])
    return inside[0] if inside else None

by_venue = collections.defaultdict(list)
for l in links: by_venue[(l['venue_dataset_id'], l['venue_id'])].append(l)

venues = []
for (ds, vid), ls in sorted(by_venue.items(), key=lambda kv: kv[0][1]):
    v = vinfo.get((ds, vid))
    if not v: continue  # listed in V['unresolved'] with the reason
    pr = probe.get(vid, {})
    piece = None if v.get('area') else point_in_piece(pr.get('cands', []))
    est = sorted({key(l) for l in ls})
    venues.append({**v, 'pointSub': pr.get('pointSub'), 'piece': piece, 'est': est})

# one building per footprint piece (or per venue when it has none)
groups = collections.OrderedDict()
for v in venues:
    k = ('cm', v['piece']['wkt']) if v['piece'] else ('venue', v['id'])
    groups.setdefault(k, []).append(v)

name_ix, name_list = {}, []
def nid(n):
    if n not in name_ix: name_ix[n] = len(name_list); name_list.append(n)
    return name_ix[n]

def ring(poly):
    return [[round(x, 6), round(y, 6)] for x, y in poly.exterior.coords]

def merged_site(vs):
    pts, seen, n, sources, on = [], set(), 0, [], []
    for v in vs:
        st = v.get('siteInfo')
        if not st: continue
        n += st['n']; sources.append(st['source']); on.append(st['on'])
        for q in st['pts']:
            if tuple(q) not in seen: seen.add(tuple(q)); pts.append(q)
    return {'pts': pts, 'n': len(pts), 'source': ' · '.join(sorted({x for x in sources if x})), 'on': max(on) if on else ''} if pts else None

buildings = []
for _, vs in groups.items():
    vs.sort(key=lambda v: -len(v['est']))
    lead = vs[0]
    est = sorted({e for v in vs for e in v['est']})
    rec = {
        'id': lead['id'],
        'venues': [{'id': v['id'], 'ds': v['ds'], 'kind': v['kind'], 'name': v['name'], 'nameEn': v['nameEn'], 'n': len(v['est']),
                    'demo': v['demo'], 'item': v['item'], 'key': v['key']} for v in vs],
        'name': lead['name'], 'nameEn': lead['nameEn'], 'kind': lead['kind'], 'lat': round(lead['lat'], 6), 'lon': round(lead['lon'], 6),
        's': lead['pointSub'] or lead['sub'],
        'est': len(est), 'hq': sum(1 for t, b in est if b == '00000'), 'br': sum(1 for t, b in est if b != '00000'), 'ent': len({t for t, b in est}),
        'links': [[t, b, nid(names.get((t, b), ''))] for t, b in sorted(est, key=lambda e: (e[1] != '00000', names.get(e, ''), e[0], e[1]))],
    }
    site = merged_site(vs)
    if site: rec['site'] = site
    if lead.get('area'): rec['area'] = lead['area']
    if len(vs) > 1: rec['points'] = [[round(v['lon'], 6), round(v['lat'], 6)] for v in vs]
    buildings.append(rec)
buildings.sort(key=lambda b: -b['est'])

meta = {
    'release': 'company-r2', 'built': 'scripts/build/buildings.py',
    'links': {'tabs': {rel: {'tab': tab, 'rows': len(tab_rows[rel])} for rel, tab, _ in TABS},
              'rows': len(links), 'venues': len(by_venue), 'venuesShown': len(venues), 'rowsShown': sum(len(v['est']) for v in venues),
              'rule': 'registered VAT address ↔ the venue’s building name and house number, or a compatible address on the same road, in the same subdistrict; confidence high',
              'unresolved': V['unresolved']},
    'venueSources': V['sources'],
    'shapes': {'drawn': 'at display time by the family massing (js/massing.js): OpenStreetMap first, with its parts and podiums, and CityMETER Building V4 only where OpenStreetMap has no building (D35, js/building-choice.js; CityMETER units in data/building-units)',
               'rule': 'the building the venue point falls in, every piece of it; the buildings at the points of its research site (site.pts); the buildings inside the outline of an industrial estate or a campus (area); else the building nearest the point within 300 m',
               'groupedBy': 'venues whose points fall in the same CityMETER Building V4 piece (probe read ' + a.probe_date + ') are one place',
               'withSite': sum(1 for b in buildings if b.get('site')), 'withArea': sum(1 for b in buildings if b.get('area')),
               'byKind': dict(collections.Counter(b['kind'] for b in buildings))},
}
out = {'meta': meta, 'names': name_list, 'buildings': buildings}
Path(a.out).write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(json.dumps({k: v for k, v in meta['links'].items() if k != 'unresolved'} | {'unresolved': len(V['unresolved'])}, ensure_ascii=False))
print(json.dumps(meta['shapes'], ensure_ascii=False))
print('buildings', len(buildings), 'bytes', Path(a.out).stat().st_size, 'sha256', hashlib.sha256(Path(a.out).read_bytes()).hexdigest())
