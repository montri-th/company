"""Per province: the subdistrict outlines of CityMETER production, simplified once with mapshaper (shared edges stay
shared), written as data/frames/<ABBR>.json with feature id = global unit index (data/index.json units)."""
import json, os, subprocess, hashlib, tempfile, collections
SITE=os.environ.get('SITE', '.')
lv0=json.load(open('gaz/base-lv0.json'))['value']
fam=json.load(open(f'{SITE}/data/provinces.geojson'))
abbr={f['properties']['code']:f['properties']['id'] for f in fam['features']}
units=[]  # global order: province code, then subdistrict code
for p in sorted(lv0['provinceInfos'],key=lambda p:p['code']):
    b=json.load(open(f"gaz/base-{p['id']}.json"))['value']
    for s in sorted(b['subdistrictInfos'],key=lambda s:s['code']): units.append((p['code'],s['code']))
idx={sc:i for i,(pc,sc) in enumerate(units)}
json.dump([sc for pc,sc in units],open('build/unit_order.json','w'))
os.makedirs(f'{SITE}/data/frames',exist_ok=True)
meta={'missing':[], 'frames':{}}
for pc in sorted({u[0] for u in units}):
    feats=[]
    for p2,sc in units:
        if p2!=pc: continue
        path=f'geom/SUBDISTRICT-{sc}.json'
        if not os.path.exists(path): meta['missing'].append(sc); continue
        g=json.loads(json.load(open(path))['value'])
        feats.append({'type':'Feature','properties':{'i':idx[sc]},'geometry':g})
    with tempfile.TemporaryDirectory() as td:
        src=f'{td}/in.json'; out=f'{td}/out.json'
        json.dump({'type':'FeatureCollection','features':feats},open(src,'w'))
        r=subprocess.run(['mapshaper',src,'-simplify','interval='+('20' if pc=='10' else '70'),'keep-shapes','-each','lx=+this.innerX.toFixed(5), ly=+this.innerY.toFixed(5)','-o',out,'precision=0.00001','format=geojson'],capture_output=True,text=True)
        if r.returncode: print(pc,r.stderr[-400:]); continue
        fc=json.load(open(out))
    for f in fc['features']:
        f['id']=f['properties']['i']; f['properties']={'i':f['properties']['i']}
    labels={f['id']:[f['properties'].get('lx'),f['properties'].get('ly')] for f in fc['features']}
    fc2={'type':'FeatureCollection','features':fc['features']}
    meta['frames'][abbr[pc]]={'n':len(fc2['features'])}
    json.dump({'units':fc2},open(f'build/frame-geom-{abbr[pc]}.json','w'),separators=(',',':'))
    # inner points from the unsimplified-then-simplified shape (mapshaper innerX/innerY)
    json.dump({str(k):v for k,v in labels.items()},open(f'build/labels-{abbr[pc]}.json','w'))
json.dump(meta,open('build/frames-meta.json','w'))
print('provinces',len(meta['frames']),'missing outlines',len(meta['missing']),meta['missing'][:10])
