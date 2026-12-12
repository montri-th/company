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

Footprint rule (one CityMETER Building V4 piece per venue, never a neighbour's by guess):
  office      the piece the point falls in, when its estimated floors reach 60 % of the Office dataset's floors;
              otherwise the tallest piece within 40 m when it reaches that bar; otherwise no footprint (a pin)
  shopping    the piece the point falls in, when it covers at least 1,000 m²; otherwise the largest piece within 25 m
              when it covers at least 5,000 m²; otherwise no footprint (a pin)
  hospital    the piece the point falls in, when it covers at least 1,000 m²; otherwise a pin
  hotel, government
              the piece the point falls in, when it covers at least 300 m²; otherwise a pin
  sites       an industrial estate, a factory, a campus or a school is a site, not one building: always a pin
  Venues whose footprint is the same piece are one building on the map (CentralWorld and its office tower).
  Height: the piece's height_m (CityMETER), else estimated floors × 3.5 m, at least 6 m.
"""
import argparse, collections, hashlib, json
from pathlib import Path

import openpyxl
from shapely import wkt as WKT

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

BAR = {'hospital': 1000, 'hotel': 300, 'government': 300}
def pick(v, cands):
    if v['site']: return None, 'site'
    inside = sorted((c for c in cands if c['d'] == 0), key=lambda c: c['area'])
    ins = inside[0] if inside else None
    if v['kind'] == 'office':
        bar = 0.6 * v['floors'] if v['floors'] else None
        if ins and (bar is None and ins['area'] >= 500 or bar is not None and (ins['fl'] or 0) >= bar): return ins, 'point-in'
        if bar is not None:
            tall = [c for c in cands if (c['fl'] or 0) >= bar]
            if tall: return max(tall, key=lambda c: c['fl']), 'tallest-within-40m'
        return None, 'none'
    if v['kind'] == 'shopping':
        if ins and ins['area'] >= 1000: return ins, 'point-in'
        big = [c for c in cands if c['d'] <= 25 and c['area'] >= 5000]
        if big: return max(big, key=lambda c: c['area']), 'largest-within-25m'
        return None, 'none'
    if ins and ins['area'] >= BAR.get(v['kind'], 10 ** 9): return ins, 'point-in'
    return None, 'none'

by_venue = collections.defaultdict(list)
for l in links: by_venue[(l['venue_dataset_id'], l['venue_id'])].append(l)

venues = []
for (ds, vid), ls in sorted(by_venue.items(), key=lambda kv: kv[0][1]):
    v = vinfo.get((ds, vid))
    if not v: continue  # listed in V['unresolved'] with the reason
    pr = probe.get(vid, {})
    piece, basis = pick(v, pr.get('cands', []))
    est = sorted({key(l) for l in ls})
    venues.append({**v, 'pointSub': pr.get('pointSub'), 'piece': piece, 'basis': basis, 'est': est})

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

buildings = []
for _, vs in groups.items():
    vs.sort(key=lambda v: -len(v['est']))
    lead = vs[0]
    est = sorted({e for v in vs for e in v['est']})
    piece = lead['piece']
    fp = None; h = None
    if piece:
        g = WKT.loads(piece['wkt'])
        polys = [g] if g.geom_type == 'Polygon' else list(g.geoms)
        fp = [ring(p) for p in polys]
        h = piece['h'] if piece['h'] and piece['h'] >= 3 else (piece['fl'] or 0) * 3.5
        h = round(max(6.0, h), 1)
    buildings.append({
        'id': lead['id'],
        'venues': [{'id': v['id'], 'ds': v['ds'], 'kind': v['kind'], 'name': v['name'], 'nameEn': v['nameEn'], 'n': len(v['est']),
                    'demo': v['demo'], 'item': v['item'], 'key': v['key']} for v in vs],
        'name': lead['name'], 'nameEn': lead['nameEn'], 'kind': lead['kind'], 'site': lead['site'], 'lat': round(lead['lat'], 6), 'lon': round(lead['lon'], 6),
        's': lead['pointSub'] or lead['sub'], 'fp': fp, 'h': h, 'basis': lead['basis'],
        'est': len(est), 'hq': sum(1 for t, b in est if b == '00000'), 'br': sum(1 for t, b in est if b != '00000'), 'ent': len({t for t, b in est}),
        'links': [[t, b, nid(names.get((t, b), ''))] for t, b in sorted(est, key=lambda e: (e[1] != '00000', names.get(e, ''), e[0], e[1]))],
    })
buildings.sort(key=lambda b: -b['est'])

meta = {
    'release': 'company-r2', 'built': 'scripts/build/buildings.py',
    'links': {'tabs': {rel: {'tab': tab, 'rows': len(tab_rows[rel])} for rel, tab, _ in TABS},
              'rows': len(links), 'venues': len(by_venue), 'venuesShown': len(venues), 'rowsShown': sum(len(v['est']) for v in venues),
              'rule': 'registered VAT address ↔ the venue’s building name and house number, or a compatible address on the same road, in the same subdistrict; confidence high',
              'unresolved': V['unresolved']},
    'venueSources': V['sources'],
    'footprints': {'source': 'CityMETER Building V4', 'api': 'https://landometer.com/api/v2/citymeter-v3/building/detailMvt/ (version V4)', 'readOn': a.probe_date,
                   'rule': 'office: the piece the point falls in when its estimated floors reach 60 % of the Office floors, else the tallest piece within 40 m that does; shopping: the piece the point falls in when ≥ 1,000 m², else the largest piece within 25 m when ≥ 5,000 m²; hospital: the piece the point falls in when ≥ 1,000 m²; hotel and government office: when ≥ 300 m²; an industrial estate, factory, campus or school is a site, always a pin; otherwise a pin',
                   'drawn': sum(1 for b in buildings if b['fp']), 'pins': sum(1 for b in buildings if not b['fp']),
                   'byBasis': dict(collections.Counter(v['basis'] for v in venues)),
                   'byKind': {k: {'venues': n, 'drawn': sum(1 for v in venues if v['kind'] == k and v['piece'])} for k, n in collections.Counter(v['kind'] for v in venues).items()}},
}
out = {'meta': meta, 'names': name_list, 'buildings': buildings}
Path(a.out).write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(json.dumps({k: v for k, v in meta['links'].items() if k != 'unresolved'} | {'unresolved': len(V['unresolved'])}, ensure_ascii=False))
print(json.dumps(meta['footprints'], ensure_ascii=False))
print('buildings', len(buildings), 'bytes', Path(a.out).stat().st_size, 'sha256', hashlib.sha256(Path(a.out).read_bytes()).hexdigest())
