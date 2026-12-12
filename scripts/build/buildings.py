#!/usr/bin/env python3
"""data/buildings.json — the buildings of 37_BUILDING_LINKS (release company-r1), drawn in 3D (0.2.0).

Owner 2026-12-12 23:11, VERBATIM: "ทำเลย ช่วย map กับ อาคารสำนักงาน, venue, shopping center, hospital หรือ อื่นๆด้วย".

Inputs (none of them is committed):
  --links     the research master's export (xlsx) with tab 37_BUILDING_LINKS: VAT establishment → venue id of
              another CityMETER dataset (research.TH.shopping SC-/VN- ids, research.TH.office OFF- ids), matched by
              the registered VAT address (building name and house number, or a compatible address on the same road,
              in the same subdistrict), confidence high
  --names     vat_coded.tsv (tid, branch, registered name, …) built from the 16 shard exports (scripts/build/README.md)
  --shopping  montri-th/shoppingcenter data/venues.json (venue points and names)
  --office    montri-th/office data/offices.json (office points, names, floors)
  --probe     build/footprint-probe.json from scripts/build/footprints.py: the CityMETER Building V4 pieces within
              40 m of each venue point (production API building/detailMvt, version V4)

Footprint rule (one CityMETER Building V4 piece per venue, never a neighbour's by guess):
  office      the piece the point falls in, when its estimated floors reach 60 % of the Office dataset's floors;
              otherwise the tallest piece within 40 m when it reaches that bar; otherwise no footprint (a pin)
  shopping    the piece the point falls in, when it covers at least 1,000 m²; otherwise the largest piece within 25 m
              when it covers at least 5,000 m²; otherwise no footprint (a pin)
  Venues whose footprint is the same piece are one building on the map (CentralWorld and its office tower).
  Height: the piece's height_m (CityMETER), else estimated floors × 3.5 m, at least 6 m.
"""
import argparse, collections, hashlib, json, math, re, sys
from pathlib import Path

import openpyxl
from shapely import wkt as WKT

ap = argparse.ArgumentParser()
ap.add_argument('--links', required=True); ap.add_argument('--names', required=True)
ap.add_argument('--shopping', required=True); ap.add_argument('--office', required=True)
ap.add_argument('--probe', required=True); ap.add_argument('--out', default='data/buildings.json')
ap.add_argument('--shopping-commit', required=True); ap.add_argument('--office-commit', required=True)
ap.add_argument('--probe-date', required=True)
a = ap.parse_args()

wb = openpyxl.load_workbook(a.links, read_only=True, data_only=True)
it = wb['37_BUILDING_LINKS'].iter_rows(values_only=True)
head = next(it)
links = [dict(zip(head, r)) for r in it if r and r[0]]
need = {(str(l['juristic_id']).zfill(13), str(l['vat_branch_no']).zfill(5)) for l in links}
names = {}
with open(a.names, encoding='utf-8') as f:
    for line in f:
        c = line.rstrip('\n').split('\t')
        if (c[0], c[1]) in need: names[(c[0], c[1])] = c[2]

shop = {r['id']: r for r in json.load(open(a.shopping))['rows']}
o = json.load(open(a.office)); cols = o['cols']
office = {k: {c: cols[c][i] for c in ('name', 'alt', 'lat', 'lon', 'floors')} for i, k in enumerate(cols['key'])}
probe = {r['id']: r for r in json.load(open(a.probe))}

THAI = re.compile('[\u0E00-\u0E7F]')
def english(name):
    """An English name only: the part of 'English / ไทย' without Thai letters, else '' (the Thai name stays, lang=th)."""
    for part in [name or ''] + (name or '').split(' / '):
        part = part.strip()
        if part and not THAI.search(part): return part
    return ''

def venue_of(ds, vid):
    if ds == 'research.TH.shopping':
        r = shop.get(vid)
        return r and {'name': r['name'], 'nameEn': english(r.get('nameEn')), 'lat': r.get('lat'), 'lon': r.get('lon'), 'kind': 'shopping', 'group': r.get('group') or '', 'floors': None}
    r = office.get(vid)
    return r and {'name': r['alt'] or r['name'], 'nameEn': english(r['name']), 'lat': r['lat'], 'lon': r['lon'], 'kind': 'office', 'group': 'office', 'floors': r['floors'] if (r['floors'] or 0) > 0 else None}

def pick(v, cands):
    inside = sorted((c for c in cands if c['d'] == 0), key=lambda c: c['area'])
    ins = inside[0] if inside else None
    if v['kind'] == 'office':
        bar = 0.6 * v['floors'] if v['floors'] else None
        if ins and (bar is None and ins['area'] >= 500 or bar is not None and (ins['fl'] or 0) >= bar): return ins, 'point-in'
        if bar is not None:
            tall = [c for c in cands if (c['fl'] or 0) >= bar]
            if tall: return max(tall, key=lambda c: c['fl']), 'tallest-within-40m'
        return None, 'none'
    if ins and ins['area'] >= 1000: return ins, 'point-in'
    big = [c for c in cands if c['d'] <= 25 and c['area'] >= 5000]
    if big: return max(big, key=lambda c: c['area']), 'largest-within-25m'
    return None, 'none'

by_venue = collections.defaultdict(list)
for l in links: by_venue[(l['venue_dataset_id'], l['venue_id'])].append(l)

venues, unresolved = [], []
for (ds, vid), rows in sorted(by_venue.items(), key=lambda kv: kv[0][1]):
    v = venue_of(ds, vid)
    if not v or v['lat'] is None:
        unresolved.append({'id': vid, 'dataset': ds, 'rows': len(rows), 'why': 'not in the venue demo file' if not v else 'no point'})
        continue
    piece, basis = pick(v, probe.get(vid, {}).get('cands', []))
    est = sorted({(str(l['juristic_id']).zfill(13), str(l['vat_branch_no']).zfill(5)) for l in rows})
    venues.append({'id': vid, 'ds': ds, **v, 'sub': collections.Counter(str(l['subdistrict_code']) for l in rows).most_common(1)[0][0],
                   'pointSub': probe.get(vid, {}).get('pointSub'), 'piece': piece, 'basis': basis, 'est': est})

# one building per footprint piece (or per venue when it has none)
groups = collections.OrderedDict()
for v in venues:
    key = ('cm', v['piece']['wkt']) if v['piece'] else ('venue', v['id'])
    groups.setdefault(key, []).append(v)

name_ix, name_list = {}, []
def nid(n):
    if n not in name_ix: name_ix[n] = len(name_list); name_list.append(n)
    return name_ix[n]

def ring(poly):
    return [[round(x, 6), round(y, 6)] for x, y in poly.exterior.coords]

buildings = []
for (kind, key), vs in groups.items():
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
        'id': lead['id'], 'venues': [{'id': v['id'], 'ds': v['ds'], 'kind': v['kind'], 'group': v['group'], 'name': v['name'], 'nameEn': v['nameEn'], 'n': len(v['est'])} for v in vs],
        'name': lead['name'], 'nameEn': lead['nameEn'], 'kind': lead['kind'], 'lat': round(lead['lat'], 6), 'lon': round(lead['lon'], 6),
        's': lead['pointSub'] or lead['sub'], 'fp': fp, 'h': h, 'basis': lead['basis'],
        'est': len(est), 'hq': sum(1 for t, b in est if b == '00000'), 'br': sum(1 for t, b in est if b != '00000'), 'ent': len({t for t, b in est}),
        'links': [[t, b, nid(names.get((t, b), ''))] for t, b in sorted(est, key=lambda e: (e[1] != '00000', names.get(e, ''), e[0], e[1]))],
    })
buildings.sort(key=lambda b: -b['est'])

meta = {
    'release': 'company-r1', 'built': 'scripts/build/buildings.py',
    'links': {'tab': '37_BUILDING_LINKS', 'rows': len(links), 'venues': len(by_venue), 'venuesShown': len(venues), 'rowsShown': sum(len(v['est']) for v in venues),
              'rule': 'registered VAT address ↔ the venue’s building name and house number, or a compatible address on the same road, in the same subdistrict; confidence high',
              'unresolved': unresolved},
    'venueSources': {'research.TH.shopping': {'demo': 'shoppingcenter', 'file': 'data/venues.json', 'commit': a.shopping_commit},
                     'research.TH.office': {'demo': 'office', 'file': 'data/offices.json', 'commit': a.office_commit}},
    'footprints': {'source': 'CityMETER Building V4', 'api': 'https://landometer.com/api/v2/citymeter-v3/building/detailMvt/ (version V4)', 'readOn': a.probe_date,
                   'rule': 'office: the piece the point falls in when its estimated floors reach 60 % of the Office floors, else the tallest piece within 40 m that does; shopping: the piece the point falls in when ≥ 1,000 m², else the largest piece within 25 m when ≥ 5,000 m²; otherwise a pin',
                   'drawn': sum(1 for b in buildings if b['fp']), 'pins': sum(1 for b in buildings if not b['fp']),
                   'byBasis': dict(collections.Counter(v['basis'] for v in venues))},
}
out = {'meta': meta, 'names': name_list, 'buildings': buildings}
Path(a.out).write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(json.dumps(meta['links'] | {'unresolved': len(unresolved)}, ensure_ascii=False))
print(json.dumps(meta['footprints'], ensure_ascii=False))
print('buildings', len(buildings), 'bytes', Path(a.out).stat().st_size, 'sha256', hashlib.sha256(Path(a.out).read_bytes()).hexdigest())
