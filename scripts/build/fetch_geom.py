import json, urllib.request, concurrent.futures as cf, os, hashlib, time, datetime
GEOM='https://landometer.com/api/v2/citymeter-v3/grocery/info/geom/{uuid}/{kind}'
UA={'User-Agent':'CityMETER-Company-build/0.1'}
def fetch(job):
    kind,uid,code=job
    path=f'geom/{kind}-{code}.json'
    if os.path.exists(path): return 'kept'
    last=None
    for a in range(5):
        try:
            url=GEOM.format(uuid=uid,kind=kind)
            with urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=90) as r: body=r.read(); st=r.status
            v=json.loads(body).get('value'); json.loads(v)
            open(path,'wb').write(body)
            json.dump({'url':url,'status':st,'bytes':len(body),'sha256':hashlib.sha256(body).hexdigest(),'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')},open(path[:-5]+'.meta.json','w'))
            return 'ok'
        except Exception as e:
            last=e; time.sleep(1.5+a*2.5)
    return f'fail {last}'
lv0=json.load(open('gaz/base-lv0.json'))['value']
jobs=[]
for p in lv0['provinceInfos']:
    jobs.append(('PROVINCE',p['id'],p['code']))
    b=json.load(open(f"gaz/base-{p['id']}.json"))['value']
    jobs+= [('DISTRICT',d['id'],d['code']) for d in b['districtInfos']]
    jobs+= [('SUBDISTRICT',s['id'],s['code']) for s in b['subdistrictInfos']]
t=time.time(); res={}
with cf.ThreadPoolExecutor(14) as ex:
    for j,r in zip(jobs,ex.map(fetch,jobs)):
        res[r.split(' ')[0]]=res.get(r.split(' ')[0],0)+1
        if r.startswith('fail'): print('FAIL',j,r,flush=True)
print(res, round(time.time()-t),'s')
