"""data/index.json, data/frames/<ABBR>.json (outlines + top lists) and data/companies.json from build/agg.json."""
import json, hashlib, os, datetime
SITE=os.environ.get('SITE', '.')
A=json.load(open('build/agg.json')); G=A['gaz']; abbr=A['abbr']; areas=A['areas']
order=json.load(open('build/unit_order.json'))
fam=json.load(open(f'{SITE}/data/provinces.geojson'))
FP={f['properties']['code']:f['properties'] for f in fam['features']}
def area(l,c): return areas.get(f'{l}:{c}') or {'est':0,'hq':0,'br':0,'hqMulti':0,'forms':[0,0,0,0],'nosub':0,'topHQ':[],'topBr':[]}
provs=[]
for code in sorted(G['P']):
    a=area('P',code); fp=FP[code]
    provs.append({'id':abbr[code],'code':code,'th':G['P'][code]['th'],'en':fp.get('nameEn') or G['P'][code]['en'],'areaSqm':G['P'][code]['areaSqm'],
      'bbox':fp['bbox'],'label':fp['label'],'est':a['est'],'hq':a['hq'],'br':a['br'],'hqMulti':a['hqMulti'],'forms':a['forms'],'nosub':a['nosub'],
      'topHQ':a['topHQ'],'topBr':a['topBr']})
dcodes=sorted(G['D'])
D={'code':dcodes,'th':[G['D'][c]['th'] for c in dcodes],'en':[G['D'][c]['en'] for c in dcodes],'p':[abbr[G['D'][c]['p']] for c in dcodes],
   'est':[area('D',c)['est'] for c in dcodes],'hq':[area('D',c)['hq'] for c in dcodes],'br':[area('D',c)['br'] for c in dcodes],
   'nosub':[area('D',c)['nosub'] for c in dcodes],'areaSqm':[G['D'][c]['areaSqm'] for c in dcodes]}
U={k:[] for k in ['code','th','en','d','p','est','hq','br','hqMulti','forms','areaSqm','center','bbox']}
frames={}
for i,sc in enumerate(order):
    s=G['S'][sc]; a=area('S',sc); pa=abbr[s['p']]
    U['code'].append(sc); U['th'].append(s['th']); U['en'].append(s['en']); U['d'].append(s['d']); U['p'].append(pa)
    for k in ['est','hq','br','hqMulti']: U[k].append(a[k])
    U['forms'].append(a['forms']); U['areaSqm'].append(s['areaSqm'])
    frames.setdefault(pa,[]).append(i)
# geometry: bbox + label from the simplified frames
for pa in frames:
    g=json.load(open(f'build/frame-geom-{pa}.json')); lab=json.load(open(f'build/labels-{pa}.json'))
    byid={f['id']:f for f in g['units']['features']}
    for i in frames[pa]:
        f=byid.get(i)
        if not f: continue
    # fill per-unit centers/bboxes
U['center']=[None]*len(order); U['bbox']=[None]*len(order)
def bb(geom):
    xs=[];ys=[]
    def walk(c):
        if isinstance(c[0],(int,float)): xs.append(c[0]); ys.append(c[1])
        else:
            for k in c: walk(k)
    walk(geom['coordinates']); return [round(min(xs),5),round(min(ys),5),round(max(xs),5),round(max(ys),5)]
frame_hash={}
for pa,idxs in frames.items():
    g=json.load(open(f'build/frame-geom-{pa}.json')); lab=json.load(open(f'build/labels-{pa}.json'))
    for f in g['units']['features']:
        i=f['id']; U['bbox'][i]=bb(f['geometry']); U['center'][i]=lab.get(str(i))
    top={str(i):{'hq':area('S',order[i])['topHQ'],'br':area('S',order[i])['topBr']} for i in idxs if area('S',order[i])['est']}
    dtop={c:{'hq':area('D',c)['topHQ'],'br':area('D',c)['topBr']} for c in dcodes if abbr[G['D'][c]['p']]==pa}
    body=json.dumps({'units':g['units'],'top':top,'districts':dtop},ensure_ascii=False,separators=(',',':')).encode()
    open(f'{SITE}/data/frames/{pa}.json','wb').write(body)
    frame_hash[pa]=hashlib.sha256(body).hexdigest()
nat=A['national']
# RELEASE=company-r2 (areas from 30_AREA_SUMMARY_R2: tab 39's 152 verified khwaeng moves and, since 0.4.5, the Khok Kwang row; scripts/build/README.md)
meta={'dataset':'research.TH.company','release':os.environ.get('RELEASE','company-r1'),'builtOn':datetime.date.today().isoformat(),
 'snapshot':'2026-11-13','sheet':'CityMETER Company Thailand — DBD, VAT & Venue Research Master 2026-12-12 (16 RD VAT establishment shards NAT-P00–P15)',
 'shardsSha256':open('raw/SHA256SUMS').read().split('\n')[0][:64],
 'gazetteer':'CityMETER production base info lv0 · lv1/{province}','outlines':'CityMETER production outlines grocery/info/geom/{uuid}/SUBDISTRICT, mapshaper interval=20 keep-shapes',
 'frames':frame_hash}
if os.environ.get('AREA_SUMMARY'): meta['areaSummary']=os.environ['AREA_SUMMARY']
json.dump({'meta':meta,'national':nat,'provinces':provs,'districts':D,'units':U},open(f'{SITE}/data/index.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump({'meta':{'dataset':'research.TH.company','snapshot':'2026-11-13','rule':'juristic persons with 10 or more VAT establishments'},'companies':A['companies']},open(f'{SITE}/data/companies.json','w'),ensure_ascii=False,separators=(',',':'))
print('units',len(order),'missing centers',sum(1 for c in U['center'] if not c),'frames',len(frames))
for f in ['index.json','companies.json']: print(f, os.path.getsize(f'{SITE}/data/{f}'))
print('frames total', sum(os.path.getsize(f'{SITE}/data/frames/{p}.json') for p in frames))
