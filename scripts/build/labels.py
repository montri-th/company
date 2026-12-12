import json, subprocess, glob, tempfile, os
for f in sorted(glob.glob('build/frame-geom-*.json')):
    pa=f.split('-')[-1][:-5]
    g=json.load(open(f))['units']
    for ft in g['features']: ft['properties']={'i':ft['id']}
    with tempfile.TemporaryDirectory() as td:
        json.dump(g,open(f'{td}/in.json','w'))
        r=subprocess.run(['mapshaper',f'{td}/in.json','-points','inner','-o',f'{td}/pts.json','precision=0.00001','format=geojson'],capture_output=True,text=True)
        if r.returncode: print(pa,r.stderr[-300:]); continue
        pts=json.load(open(f'{td}/pts.json'))
    lab={str(p['properties']['i']):[round(c,5) for c in p['geometry']['coordinates']] for p in pts['features'] if p.get('geometry')}
    json.dump(lab,open(f'build/labels-{pa}.json','w'))
print('ok')
