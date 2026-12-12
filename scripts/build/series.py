import openpyxl, json, collections
wb=openpyxl.load_workbook('raw/master_r1.xlsx',read_only=True)
A=json.load(open('build/agg.json')); abbr=A['abbr']
def rows(name):
    it=wb[name].iter_rows(values_only=True); h=next(it)
    for r in it:
        if r and r[0] is not None: yield dict(zip(h,r))
# --- DBD monthly
ts=collections.defaultdict(dict)
for r in rows('32_TS_MONTHLY'):
    if r['province_code']=='TH': ts['TH'][r['month']]=(r['registration_count'],r['closure_count'],r['registration_count_basis'],r['closure_count_basis'])
    else: ts[r['province_code']][r['month']]=(r['new_event_rows_admitted'],r['closure_event_rows_admitted'],'event_rows','event_rows')
months=[m for m in sorted(ts['TH']) if m>='2020-01']
national_only={m for m in months if ts['TH'][m][2]=='DBD_published_report_national_only'}
def fill(a,b):
    if a=='TH': return [ts[a].get(m,(None,None))[b] for m in months]
    return [None if m in national_only else ts[a].get(m,(None,None))[b] for m in months]
nat_new=fill('TH',0); nat_closed=fill('TH',1)
print('months',months[0],months[-1],len(months),'new missing',sum(v is None for v in nat_new),'closed missing',sum(v is None for v in nat_closed))
first_closed=next(m for m,v in zip(months,nat_closed) if v is not None)
print('first closure month',first_closed, 'closed present', [m for m,v in zip(months,nat_closed) if v is not None][:5], '...')
# check: province sums vs national for registration
bad=0
for m in months:
    s=sum((ts[p].get(m,(None,))[0] or 0) for p in ts if p!='TH')
    c=sum((ts[p].get(m,(None,None))[1] or 0) for p in ts if p!='TH'); nc=ts['TH'][m][1]
    if nc is not None and abs(c-nc)>0: bad+=1000
    n=ts['TH'][m][0]
    if n is not None and abs(s-n)>0: bad+=1
print('months where province registrations != national', bad, 'codes', sorted(set(ts)-set(abbr))[:5])
gaps=[m for m,v in zip(months,nat_new) if v is None]; print('new missing months sample', gaps[:6], gaps[-6:])
print('national-only months', len(national_only), min(national_only) if national_only else '', max(national_only) if national_only else '')
dbd={'nationalOnly':sorted(national_only),'months':months,'national':{'new':nat_new,'closed':nat_closed},'byProvince':{}}
for p in ts:
    if p=='TH': continue
    if p not in abbr: dbd['unknownProvince']={'new':fill(p,0),'closed':fill(p,1)}; continue
    dbd['byProvince'][abbr[p]]={'new':fill(p,0),'closed':fill(p,1)}
# --- VAT survivors by year
vy=collections.defaultdict(lambda: collections.defaultdict(lambda:[0,0]))
for r in rows('32B_TS_VAT_ESTABLISHMENTS'):
    if not str(r['approval_month'])[:4].isdigit(): vy['unknown_month'][0][0]+=int(r['hq_survivors'] or 0); continue
    y=int(str(r['approval_month'])[:4]); p=r['province_code']
    vy[p][y][0]+=int(r['hq_survivors'] or 0); vy[p][y][1]+=int(r['branch_survivors'] or 0)
years=list(range(min(vy['TH']),max(vy['TH'])+1)); print('unknown approval month rows hq', vy['unknown_month'][0][0])
vat={'years':years,'national':{'hq':[vy['TH'][y][0] for y in years],'br':[vy['TH'][y][1] for y in years]},'byProvince':{}}
for p in vy:
    if p=='TH' or p not in abbr: continue
    vat['byProvince'][abbr[p]]={'hq':[vy[p][y][0] for y in years],'br':[vy[p][y][1] for y in years]}
print('vat years',years[0],years[-1],'national total',sum(vat['national']['hq'])+sum(vat['national']['br']))
# --- DBD benchmark
bench={}
for r in rows('35_DBD_BENCHMARK'):
    if r['area_level']=='province' and r['area_code'] in abbr: bench[abbr[r['area_code']]]={'dbd':r['dbd_active_entities'],'asOf':r['dbd_as_of'],'vat':r['vat_juristic_entities']}
    else: bench[r['area_code']]={'dbd':r['dbd_active_entities'],'asOf':r['dbd_as_of'],'vat':r['vat_juristic_entities'],'level':r['area_level']}
print('bench', len(bench), [ (k,v) for k,v in bench.items() if len(k)!=3][:3])
out={'meta':{'dataset':'research.TH.company','release':'company-r1','sheetExportSha256':'334edc56882970ccbc7536ae79b7a164ff1c8a4bb6a6d1752a63442495c2a313',
  'dbd':'32_TS_MONTHLY: DBD registration and dissolution event files on data.go.th / opendata.dbd.go.th, by head-office province at registration; null = no file for that month',
  'vat':'32B_TS_VAT_ESTABLISHMENTS: RD VAT list of 13 Nov 2026, approval month of establishments still listed (survivors)',
  'bench':'35_DBD_BENCHMARK: DBD active juristic persons by province (DBD data report 2025, 31 Dec 2025) against VAT-registered juristic persons; across sources and dates'},
 'dbd':dbd,'vat':vat,'bench':bench}
json.dump(out,open(os.path.join(os.environ.get('SITE', '.'), 'data/series.json'),'w'),ensure_ascii=False,separators=(',',':'))
import os; print('series.json',os.path.getsize(os.path.join(os.environ.get('SITE', '.'), 'data/series.json')))
# --- independent check: my aggregates vs 30_AREA_SUMMARY
areas=A['areas']; diff=collections.Counter(); n=0
lvl={'province':'P','district':'D','subdistrict':'S'}
for r in rows('30_AREA_SUMMARY'):
    L=lvl.get(r['area_level'])
    if not L: continue
    a=areas.get(f"{L}:{r['area_code']}",{'hq':0,'br':0,'est':0}); n+=1
    for k,col in (('hq','hq_establishments'),('br','branch_establishments'),('est','all_establishments')):
        if int(r[col] or 0)!=a[k]: diff[(L,k)]+=1
print('30_AREA_SUMMARY rows compared',n,'mismatches',dict(diff))
