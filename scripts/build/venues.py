"""Resolve every venue of the research sheet's building links to a point and a name in its own CityMETER demo.

  python3 scripts/build/venues.py --links <master export.xlsx> --links2 <company-r2 companion export.xlsx> \
      --fam <folder holding the family demo clones> --out build/venues-all.json

Links: tab 37_BUILDING_LINKS (company-r1) and tab 40_BUILDING_LINKS_R2 (company-r2). A venue is joined by its dataset
id and venue id only, never by a name. Its point, names and the address of its page come from the demo of its own
dataset, read at the commit recorded in the output (`sources`):

  research.TH.shopping            shoppingcenter  data/venues.json       e=venue:<id>
  research.TH.office              office          data/offices.json      e=office:<id>
  research.TH.hospital            hospital        data/hospitals.json    e=facility:<id>
  research.TH.hotel               hotel           data/hotels.json       e=hotel:<id> (HT- ids; other ids have no point here)
  research.TH.industrial_estates  industrialestate (factory repository) data/estates.json + boundaries.geojson  e=estate:<id>
  research.TH.factory             factory         data/factories.json    e=factory:<registration no.> (id factory-reg:<no.>)
  research.TH.university          university      data/universities.json sites  e=site:<id>
  research.TH.school              school          data/schools.json      e=school:<uuid> (id SCH-CM-<uuid>)
  research.TH.government_office   governmentoffice data/offices.json     e=office:<first 10 hex digits of the uuid>

Since 0.4.0 the map draws each venue the way its own demo does (the family's massing, js/massing.js): `pts` are the
interior points of the buildings of the venue's research site when its demo has one (Shopping Center
data/venue-sites.json, Hospital and Hotel siteGroups, Government Office data/sites.json, Factory data/factory-sites.json);
`area` is the outline of an industrial estate (Industrial Estate data/boundaries.geojson) or of a university campus
(University data/campus.json); otherwise the building the venue's point falls in, as in its demo.
"""
import argparse, collections, json, re, subprocess
from pathlib import Path

import openpyxl
from shapely.geometry import shape

ap = argparse.ArgumentParser()
ap.add_argument('--links', required=True); ap.add_argument('--links2', required=True)
ap.add_argument('--fam', required=True); ap.add_argument('--out', default='build/venues-all.json')
a = ap.parse_args()
F = Path(a.fam)

THAI = re.compile('[฀-๿]')
def english(name):
    """An English name only: the part of 'English / ไทย' without Thai letters, else ''."""
    for part in [name or ''] + (name or '').split(' / '):
        part = part.strip()
        if part and not THAI.search(part): return part
    return ''

def commit(repo):
    return subprocess.run(['git', '-C', str(F / repo), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()

def rows(path, tab):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    it = wb[tab].iter_rows(values_only=True); head = next(it)
    return [dict(zip(head, r)) for r in it if r and r[0]]

links = [(l, 'company-r1', '37_BUILDING_LINKS') for l in rows(a.links, '37_BUILDING_LINKS')] + \
        [(l, 'company-r2', '40_BUILDING_LINKS_R2') for l in rows(a.links2, '40_BUILDING_LINKS_R2')]
by_venue = collections.defaultdict(list)
for l, rel, tab in links: by_venue[(l['venue_dataset_id'], l['venue_id'])].append((l, rel, tab))

def cols_index(path, key='key'):
    c = json.load(open(path))['cols']
    return {k: {f: c[f][i] for f in c} for i, k in enumerate(c[key])}

SRC = {}
def source(ds, demo, repo, file):
    SRC[ds] = {'demo': demo, 'repository': f'montri-th/{repo.split("/")[0]}', 'file': file, 'commit': commit(repo.split('/')[0])}

shop = {r['id']: r for r in json.load(open(F / 'shoppingcenter/data/venues.json'))['rows']}; source('research.TH.shopping', 'shoppingcenter', 'shoppingcenter', 'data/venues.json')
office = cols_index(F / 'office/data/offices.json'); source('research.TH.office', 'office', 'office', 'data/offices.json')
hospital = cols_index(F / 'hospital/data/hospitals.json'); source('research.TH.hospital', 'hospital', 'hospital', 'data/hospitals.json')
hotel = cols_index(F / 'hotel/data/hotels.json'); source('research.TH.hotel', 'hotel', 'hotel', 'data/hotels.json')
estates = {e['id']: e for e in json.load(open(F / 'factory/industrialestate/data/estates.json'))['estates']}
estate_shape = {f['properties']['id']: shape(f['geometry']) for f in json.load(open(F / 'factory/industrialestate/data/boundaries.geojson'))['features']}
source('research.TH.industrial_estates', 'industrialestate', 'factory', 'industrialestate/data/estates.json + industrialestate/data/boundaries.geojson')
factory = cols_index(F / 'factory/data/factories.json'); source('research.TH.factory', 'factory', 'factory', 'data/factories.json')
usites = cols_index_sites = (lambda c: {k: {f: c[f][i] for f in c} for i, k in enumerate(c['key'])})(json.load(open(F / 'university/data/universities.json'))['sites'])
source('research.TH.university', 'university', 'university', 'data/universities.json (sites)')
school = cols_index(F / 'school/data/schools.json'); source('research.TH.school', 'school', 'school', 'data/schools.json')
gov = cols_index(F / 'governmentoffice/data/offices.json'); source('research.TH.government_office', 'governmentoffice', 'governmentoffice', 'data/offices.json')

# ---- research sites of the venues' own demos (one interior point per building) ----
venue_sites = json.load(open(F / 'shoppingcenter/data/venue-sites.json'))['sites']
def site_groups(path):
    j = json.load(open(path)); c = j['cols']; meta = j['meta'].get('siteGroups') or {}
    index = {k: i for i, k in enumerate(c['key'])}
    return j.get('siteGroups') or {}, index, meta.get('sources') or {}
hos_sites, hos_index, hos_src = site_groups(F / 'hospital/data/hospitals.json')
hot_sites, hot_index, hot_src = site_groups(F / 'hotel/data/hotels.json')
gov_sites = json.load(open(F / 'governmentoffice/data/sites.json'))['sites']
fac_sites = json.load(open(F / 'factory/data/factory-sites.json'))['sites']
campus_geom = json.load(open(F / 'university/data/campus.json'))['geometry']

def clean_pts(pts):
    return [[round(float(x), 6), round(float(y), 6)] for x, y in (pts or []) if x is not None and y is not None]

def outer_ring(geom):
    g = shape(geom)
    if g.geom_type == 'MultiPolygon': g = max(g.geoms, key=lambda q: q.area)
    g = g.simplify(0.00002, preserve_topology=True)
    return [[round(x, 6), round(y, 6)] for x, y in g.exterior.coords]

def site_of(ds, key):
    """{pts, n, source, on} of the venue's research site in its own demo, or None."""
    if ds == 'research.TH.shopping':
        x = venue_sites.get(key)
        return x and {'pts': clean_pts(x.get('points')), 'n': x.get('n') or len(x.get('points') or []), 'source': x.get('source') or '', 'on': x.get('checked') or x.get('on') or ''}
    if ds in ('research.TH.hospital', 'research.TH.hotel'):
        groups, index, src = (hos_sites, hos_index, hos_src) if ds == 'research.TH.hospital' else (hot_sites, hot_index, hot_src)
        i = index.get(key); x = groups.get(str(i)) if i is not None else None
        return x and {'pts': clean_pts(x.get('pts')), 'n': x.get('n') or len(x.get('pts') or []), 'source': src.get(x.get('src'), x.get('src') or ''), 'on': x.get('on') or ''}
    if ds == 'research.TH.government_office':
        x = gov_sites.get(key)
        return x and {'pts': clean_pts(x.get('pts')), 'n': x.get('n') or len(x.get('pts') or []), 'source': x.get('src') or '', 'on': x.get('on') or ''}
    if ds == 'research.TH.factory':
        x = fac_sites.get(key)
        return x and {'pts': clean_pts(x.get('pts')), 'n': x.get('n') or len(x.get('pts') or []), 'source': x.get('src') or '', 'on': x.get('on') or ''}
    return None

def area_of(ds, key):
    """{ring, source} — the outline of an estate or a campus in its own demo, or None."""
    if ds == 'research.TH.industrial_estates':
        g = estate_shape.get(key)
        b = (estates.get(key) or {}).get('boundary') or {}
        return g is not None and {'ring': outer_ring(g.__geo_interface__), 'source': b.get('labelTh') or 'OpenStreetMap', 'ref': b.get('version') or ''}
    if ds == 'research.TH.university':
        r = usites.get(key)
        e = r and r.get('extent')
        if e is None or not (0 <= int(e) < len(campus_geom)): return None
        x = campus_geom[int(e)]
        return {'ring': outer_ring(x['g']), 'source': x.get('credit') or 'OpenStreetMap', 'ref': x.get('src') or ''}
    return None

def resolve(ds, vid):
    """→ (venue dict, None) or (None, why)."""
    if ds == 'research.TH.shopping':
        r = shop.get(vid)
        if not r: return None, 'not in the venue demo file'
        return {'kind': 'shopping', 'site': False, 'name': r['name'], 'nameEn': english(r.get('nameEn')), 'lat': r.get('lat'), 'lon': r.get('lon'), 'floors': None, 'demo': 'shoppingcenter', 'item': 'venue', 'key': vid}, None
    if ds == 'research.TH.office':
        r = office.get(vid)
        if not r: return None, 'not in the venue demo file'
        return {'kind': 'office', 'site': False, 'name': r['alt'] or r['name'], 'nameEn': english(r['name']), 'lat': r['lat'], 'lon': r['lon'], 'floors': r['floors'] if (r['floors'] or 0) > 0 else None, 'demo': 'office', 'item': 'office', 'key': vid}, None
    if ds == 'research.TH.hospital':
        r = hospital.get(vid)
        if not r: return None, 'not in the venue demo file'
        return {'kind': 'hospital', 'site': False, 'name': r['name'], 'nameEn': '', 'lat': r['lat'], 'lon': r['lon'], 'floors': None, 'demo': 'hospital', 'item': 'facility', 'key': vid}, None
    if ds == 'research.TH.hotel':
        r = hotel.get(vid)
        if not r: return None, 'id not in the Hotel demo file (its point is in the hotel research master)'
        return {'kind': 'hotel', 'site': False, 'name': r['name'], 'nameEn': english(r.get('nameEn')), 'lat': r['lat'], 'lon': r['lon'], 'floors': None, 'demo': 'hotel', 'item': 'hotel', 'key': vid}, None
    if ds == 'research.TH.industrial_estates':
        e = estates.get(vid); g = estate_shape.get(vid)
        if not e: return None, 'not in the venue demo file'
        if g is None: return None, 'no outline in the demo, so no point'
        p = g.representative_point()
        return {'kind': 'estate', 'site': True, 'name': e['name'], 'nameEn': english(e.get('nameEn')), 'lat': round(p.y, 6), 'lon': round(p.x, 6), 'floors': None, 'demo': 'industrialestate', 'item': 'estate', 'key': vid}, None
    if ds == 'research.TH.factory':
        key = vid.split(':', 1)[1] if vid.startswith('factory-reg:') else vid
        r = factory.get(key)
        if not r: return None, 'not in the venue demo file'
        return {'kind': 'factory', 'site': True, 'name': r['name'], 'nameEn': '', 'lat': r['lat'], 'lon': r['lon'], 'floors': None, 'demo': 'factory', 'item': 'factory', 'key': key}, None
    if ds == 'research.TH.university':
        r = usites.get(vid)
        if not r: return None, 'not in the venue demo file'
        return {'kind': 'campus', 'site': True, 'name': r['name'], 'nameEn': '', 'lat': r['lat'], 'lon': r['lon'], 'floors': None, 'demo': 'university', 'item': 'site', 'key': vid}, None
    if ds == 'research.TH.school':
        key = vid[len('SCH-CM-'):] if vid.startswith('SCH-CM-') else vid
        r = school.get(key)
        if not r: return None, 'not in the venue demo file'
        return {'kind': 'school', 'site': True, 'name': r['name'], 'nameEn': english(r.get('nameEn')), 'lat': r['lat'], 'lon': r['lon'], 'floors': None, 'demo': 'school', 'item': 'school', 'key': key}, None
    if ds == 'research.TH.government_office':
        key = vid.replace('-', '')[:10]
        r = gov.get(key)
        if not r: return None, 'not in the venue demo file'
        return {'kind': 'government', 'site': False, 'name': r['name'], 'nameEn': '', 'lat': r['lat'], 'lon': r['lon'], 'floors': None, 'demo': 'governmentoffice', 'item': 'office', 'key': key}, None
    return None, f'dataset {ds} has no demo here'

venues, unresolved = [], []
for (ds, vid), ls in sorted(by_venue.items(), key=lambda kv: kv[0][1]):
    v, why = resolve(ds, vid)
    rel = sorted({rel for _, rel, _ in ls})
    if v and (v['lat'] in (None, '') or v['lon'] in (None, '')): v, why = None, 'no point'
    if not v:
        unresolved.append({'id': vid, 'dataset': ds, 'rows': len(ls), 'release': rel, 'why': why}); continue
    sub = collections.Counter(str(l['subdistrict_code']) for l, _, _ in ls).most_common(1)[0][0]
    extra = {}
    st = site_of(ds, v['key'])
    if st and len(st['pts']) >= 1: extra['siteInfo'] = st
    ar = area_of(ds, v['key'])
    if ar: extra['area'] = ar
    venues.append({'id': vid, 'ds': ds, **v, 'lat': float(v['lat']), 'lon': float(v['lon']), 'sub': sub, 'n': len(ls), 'release': rel, **extra})

out = {'sources': SRC, 'venues': venues, 'unresolved': unresolved,
       'links': {'company-r1': sum(1 for _, r, _ in links if r == 'company-r1'), 'company-r2': sum(1 for _, r, _ in links if r == 'company-r2')}}
Path(a.out).write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')
print('venues', len(venues), 'unresolved', len(unresolved), 'rows unresolved', sum(u['rows'] for u in unresolved),
      dict(collections.Counter(v['kind'] for v in venues)), 'with site', sum(1 for v in venues if v.get('siteInfo')), 'with area', sum(1 for v in venues if v.get('area')))
