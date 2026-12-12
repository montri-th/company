"""Fetch the CityMETER Building V4 footprint that contains a point (production MVT API, one tile unit)."""
import json, glob, math, urllib.request, mapbox_vector_tile
from shapely.geometry import shape, Point, Polygon, MultiPolygon
API = 'https://landometer.com/api/v2/citymeter-v3/building/detailMvt/{z}/{x}/{y}?inTileType={t}&inTileId={u}&version=V4'
import os
SUB = {}
# CityMETER production base info (grocery/info/base) read into the work folder: CM_BASE_GLOB, default gaz/base-*.json
for f in glob.glob(os.environ.get('CM_BASE_GLOB', 'gaz/base-*.json')):
    v = json.load(open(f)).get('value') or {}
    for s in v.get('subdistrictInfos') or []:
        SUB[str(s.get('code'))] = s.get('uuid') or s.get('id')
def tile_of(lon, lat, z):
    n = 2 ** z; x = int((lon + 180) / 360 * n); y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return x, y
def to_lonlat(px, py, x, y, z, extent):
    n = 2 ** z; lon = (x + px / extent) / n * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + 1 - py / extent) / n))))
    return lon, lat
def fetch(z, x, y, unit, ttype='SUBDISTRICT'):
    req = urllib.request.Request(API.format(z=z, x=x, y=y, t=ttype, u=unit), headers={'User-Agent': 'citymeter-company-build'})
    return urllib.request.urlopen(req, timeout=40).read()
def footprint(lon, lat, sub_code, z=16):
    unit = SUB.get(sub_code)
    if not unit: return None, 'no unit'
    x, y = tile_of(lon, lat, z)
    data = fetch(z, x, y, unit)
    if not data: return None, 'empty tile'
    t = mapbox_vector_tile.decode(data, default_options={'y_coord_down': False})
    p = Point(lon, lat); best = None
    for lname, layer in t.items():
        ext = layer.get('extent', 4096)
        for f in layer['features']:
            g = f['geometry']
            if g['type'] not in ('Polygon', 'MultiPolygon'): continue
            polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
            for poly in polys:
                rings = [[to_lonlat(px, py, x, y, z, ext) for px, py in ring] for ring in poly]
                try: sh = Polygon(rings[0], rings[1:])
                except Exception: continue
                if sh.is_valid and sh.contains(p):
                    if best is None or sh.area < best[0].area: best = (sh, f.get('properties', {}), lname)
    if not best: return None, f'no footprint contains the point (features {sum(len(l["features"]) for l in t.values())})'
    return best, 'ok'
