"""Aggregate the RD VAT establishment snapshot (16 shards of the Company Research Master) to provinces, districts and
subdistricts of the CityMETER production gazetteer. Output: build/agg.json (read by build/frames.py and build/index.py)."""
import os, json, collections, re
lv0=json.load(open('gaz/base-lv0.json'))['value']
fam=json.load(open(os.path.join(os.environ.get('SITE', '.'), 'data/provinces.geojson')))
abbr={f['properties']['code']:f['properties']['id'] for f in fam['features']}
G={'P':{},'D':{},'S':{}}
for p in lv0['provinceInfos']:
    G['P'][p['code']]={'th':p['nameTh'],'en':p.get('nameEn') or '','areaSqm':p.get('areaSqm')}
    b=json.load(open(f"gaz/base-{p['id']}.json"))['value']
    for d in b['districtInfos']: G['D'][d['code']]={'th':d['nameTh'],'en':d.get('nameEn') or '','areaSqm':d.get('areaSqm'),'p':p['code']}
    for s in b['subdistrictInfos']: G['S'][s['code']]={'th':s['nameTh'],'en':s.get('nameEn') or '','areaSqm':s.get('areaSqm'),'d':s['code'][:4],'p':p['code']}
FORMS=['company_limited','public_company_limited','limited_partnership','registered_ordinary_partnership']
def blank(): return {'est':0,'hq':0,'br':0,'hqMulti':0,'forms':[0,0,0,0],'nosub':0}
A={'P':collections.defaultdict(blank),'D':collections.defaultdict(blank),'S':collections.defaultdict(blank)}
ent={}
rows=[]
for line in open('vat_coded.tsv',encoding='utf-8'):
    tid,b,name,lf,p,dc,sc,how=line.rstrip('\n').split('\t')[:8]
    rows.append((tid,b,lf,p,dc,sc))
    e=ent.get(tid)
    if e is None: e=ent[tid]={'n':name,'lf':lf,'est':0,'br':0,'hq':None,'provs':collections.Counter()}
    e['est']+=1
    if b=='00000': e['hq']=(p,dc,sc)
    else: e['br']+=1
    e['provs'][p]+=1
# area counts
subBr=collections.defaultdict(collections.Counter)   # sub -> entity -> branches in it
for tid,b,lf,p,dc,sc in rows:
    e=ent[tid]; fi=FORMS.index(lf) if lf in FORMS else None
    for lvl,code in (('P',p),('D',dc),('S',sc)):
        if not code: continue
        a=A[lvl][code]; a['est']+=1
        if b=='00000':
            a['hq']+=1
            if fi is not None: a['forms'][fi]+=1
            if e['est']>1: a['hqMulti']+=1
        else: a['br']+=1
    if dc and not sc: A['D'][dc]['nosub']+=1
    if p and not dc: A['P'][p]['nosub']+=1
    if b!='00000' and sc: subBr[sc][tid]+=1
# top lists per subdistrict and per district/province
hqIn={'P':collections.defaultdict(list),'D':collections.defaultdict(list),'S':collections.defaultdict(list)}
for tid,e in ent.items():
    if e['hq'] and e['est']>1:
        p,dc,sc=e['hq']
        for lvl,code in (('P',p),('D',dc),('S',sc)):
            if code: hqIn[lvl][code].append(tid)
def topHQ(lst,k=5):
    return [[t,ent[t]['n'],ent[t]['est']] for t in sorted(lst,key=lambda t:(-ent[t]['est'],t))[:k]]
brIn={'P':collections.defaultdict(collections.Counter),'D':collections.defaultdict(collections.Counter)}
for sc,cnt in subBr.items():
    for t,n in cnt.items():
        brIn['D'][sc[:4]][t]+=n; brIn['P'][sc[:2]][t]+=n
out={'gaz':G,'abbr':abbr,'areas':{},'national':{}}
for lvl in 'PDS':
    for code,a in A[lvl].items():
        rec=dict(a)
        rec['topHQ']=topHQ(hqIn[lvl].get(code,[]), 5 if lvl=='S' else 8)
        cnt = subBr.get(code) if lvl=='S' else brIn[lvl].get(code)
        rec['topBr']=[[t,ent[t]['n'],n] for t,n in (cnt.most_common(5 if lvl=='S' else 8) if cnt else [])]
        out['areas'][f'{lvl}:{code}']=rec
nat=blank()
for tid,b,lf,p,dc,sc in rows:
    nat['est']+=1
    if b=='00000':
        nat['hq']+=1
        if lf in FORMS: nat['forms'][FORMS.index(lf)]+=1
        if ent[tid]['est']>1: nat['hqMulti']+=1
    else: nat['br']+=1
nat['entities']=len(ent); nat['noHQ']=sum(1 for e in ent.values() if not e['hq'])
nat['entForms']=[sum(1 for e in ent.values() if e['lf']==f) for f in FORMS]
nat['unassigned']={'province':sum(1 for r in rows if not r[3] or r[3] not in G['P']),'district':sum(1 for r in rows if not r[4]),'subdistrict':sum(1 for r in rows if not r[5])}
size=collections.Counter()
for e in ent.values():
    n=e['est']; size['1' if n==1 else '2-9' if n<10 else '10-99' if n<100 else '100-999' if n<1000 else '1000+']+=1
nat['sizes']=dict(size)
nat['topCompanies']=[[t,e['n'],e['est'],len(e['provs'])] for t,e in sorted(ent.items(),key=lambda kv:-kv[1]['est'])[:10]]
out['national']=nat
# companies for search (>=10 establishments)
comp=[]
for t,e in ent.items():
    if e['est']>=10:
        hq=e['hq'] or ('','','')
        comp.append({'id':t,'n':e['n'],'f':FORMS.index(e['lf']) if e['lf'] in FORMS else -1,'est':e['est'],'br':e['br'],
                     'hq':[abbr.get(hq[0],''),hq[1],hq[2]],'p':[[abbr.get(p,p),n] for p,n in e['provs'].most_common()]})
comp.sort(key=lambda c:-c['est'])
out['companies']=comp
json.dump(out,open('build/agg.json','w'),ensure_ascii=False)
print('areas',{l:len(A[l]) for l in A},'companies',len(comp),'national',{k:v for k,v in nat.items() if k!='topCompanies'})
print('BKK',A['P']['10']['est'],A['P']['10']['hq'], 'share hq', round(100*A['P']['10']['hq']/nat['hq'],1))
tops=sorted(A['S'].items(),key=lambda kv:-kv[1]['hq'])[:12]
for c,a in tops: print(c,G['S'][c]['th'],G['D'][c[:4]]['th'],G['P'][c[:2]]['th'],a['hq'],a['br'])
