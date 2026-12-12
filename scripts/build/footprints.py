"""For each linked venue (37_BUILDING_LINKS → family demo id → point), read CityMETER Building V4 at the point:
the footprint that contains the point and the candidates within 40 m. Writes build/footprint-probe.json."""
import json, glob, sys, math, time
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))  # cmtile.py sits beside this file
import cmtile, mapbox_vector_tile
from shapely.geometry import shape, Point, Polygon
from shapely.strtree import STRtree
subs, codes = [], []
for f in glob.glob('geom/SUBDISTRICT-*.json'):
    if f.endswith('.meta.json'): continue
    g = json.loads(json.load(open(f))['value']); geom = shape(g['geometry'] if 'geometry' in g else (g['features'][0]['geometry'] if 'features' in g else g))
    subs.append(geom); codes.append(f.split('-')[-1][:-5])
tree = STRtree(subs)
def sub_at(lon, lat):
    p = Point(lon, lat)
    for i in tree.query(p):
        if subs[i].contains(p): return codes[i]
    return None
M = 111320.0
def polys_near(lon, lat, code, radius=40, z=16):
    unit = cmtile.SUB.get(code)
    x, y = cmtile.tile_of(lon, lat, z)
    out = []
    n = 2 ** z
    fx = (lon + 180) / 360 * n; fy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    tile_m = 40075016.7 * math.cos(math.radians(lat)) / n
    edge = radius / tile_m
    xs = sorted({int(fx - edge), int(fx), int(fx + edge)}); ys = sorted({int(fy - edge), int(fy), int(fy + edge)})
    for tx in xs:
        for ty in ys:
            dx, dy = tx - x, ty - y
            data = cmtile.fetch(z, tx, ty, unit)
            if not data: continue
            t = mapbox_vector_tile.decode(data, default_options={'y_coord_down': False})
            for layer in t.values():
                ext = layer.get('extent', 4096)
                for f in layer['features']:
                    g = f['geometry']
                    if g['type'] not in ('Polygon', 'MultiPolygon'): continue
                    for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
                        rings = [[cmtile.to_lonlat(px, py, x + dx, y + dy, z, ext) for px, py in ring] for ring in poly]
                        try: sh = Polygon(rings[0], rings[1:])
                        except Exception: continue
                        if not sh.is_valid: sh = sh.buffer(0)
                        k = math.cos(math.radians(lat))
                        d = sh.distance(Point(lon, lat)) * M  # degrees → m (rough, lat scale ignored for small d)
                        if d <= radius: out.append({'d': round(d, 1), 'area': round(sh.area * M * M * k), 'h': float(f['properties'].get('height_m') or 0), 'fl': f['properties'].get('estimated_floor'), 'wkt': sh.wkt, 'tile': [z, x + dx, y + dy]})
    # one tile row per building piece: drop exact duplicates across tiles
    seen, uniq = set(), []
    for o in sorted(out, key=lambda o: (o['d'], -o['area'])):
        key = (o['area'], o['h'], round(o['d']))
        if key in seen: continue
        seen.add(key); uniq.append(o)
    return uniq
from concurrent.futures import ThreadPoolExecutor
import argparse
ap = argparse.ArgumentParser()
ap.add_argument('--venues', default='build/venues-all.json', help='scripts/build/venues.py output (or a plain list)')
ap.add_argument('--reuse', default=None, help='an earlier probe: venues already in it are not read again')
ap.add_argument('--out', default='build/footprint-probe.json')
args = ap.parse_args()
V = json.load(open(args.venues))
V = V['venues'] if isinstance(V, dict) else V
done = {r['id']: r for r in json.load(open(args.reuse))} if args.reuse else {}
V = [v for v in V if v['id'] not in done]
def one(v):
    if not (v.get('lat') and v.get('lon')): return {**v, 'pointSub': None, 'cands': []}
    code = sub_at(v['lon'], v['lat']) or v['sub']
    for attempt in range(3):
        try: return {**v, 'pointSub': code, 'cands': polys_near(v['lon'], v['lat'], code)}
        except Exception as e: err = str(e); time.sleep(2)
    return {**v, 'pointSub': code, 'cands': [], 'error': err}
with ThreadPoolExecutor(max_workers=12) as pool:
    res = list(pool.map(one, V))
json.dump(list(done.values()) + res, open(args.out, 'w'), ensure_ascii=False)
print('read', len(res), 'reused', len(done), 'errors', sum(1 for r in res if r.get('error')))
