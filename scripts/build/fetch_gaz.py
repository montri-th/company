import json, urllib.request, concurrent.futures as cf, os, hashlib, time
API='https://landometer.com/api/v2/citymeter-v3/base/info/'
UA={'User-Agent':'CityMETER-Company-build/0.1'}
def get(url, path):
    if os.path.exists(path): return 'kept'
    for a in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60) as r: b=r.read()
            json.loads(b); open(path,'wb').write(b); return 'ok'
        except Exception as e:
            err=e; time.sleep(2+a*2)
    return f'fail {err}'
print(get(API+'lv0','gaz/base-lv0.json'))
lv0=json.load(open('gaz/base-lv0.json'))['value']
provs=lv0['provinceInfos']
with cf.ThreadPoolExecutor(6) as ex:
    res=list(ex.map(lambda p:(p['code'],get(API+'lv1/'+p['id'],f"gaz/base-{p['id']}.json")),provs))
print(len(provs), sum(1 for c,r in res if r in('ok','kept')), [x for x in res if x[1] not in ('ok','kept')])
b=json.load(open(f"gaz/base-{provs[0]['id']}.json"))['value']
print(list(b.keys()))
for k,v in b.items():
    if isinstance(v,list) and v: print(k,len(v), json.dumps(v[0],ensure_ascii=False)[:300])
