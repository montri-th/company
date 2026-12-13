"""Registered capital of every VAT-registered juristic person, summed by head-office area (not shown on the page yet).

Owner 2026-12-13 00:47, VERBATIM: “เลือก (ก) หาทุนให้ครบทุกรายจากแหล่งที่ใช้ซ้ำได้ก่อน แล้วค่อยใช้เป็นตัววัดหลัก”, and
14:10, VERBATIM: “ทำตามที่พี่แนะนำ” (a script on the owner's computer reads the DBD Open API for every juristic person).

Input  --results  results.csv of citymeter-capital-crawl (header below; a juristic person read twice keeps its last row
                  whose HTTP status is final: 200, 400 or 404; a 403 is DBD's throttle, never an answer — crawl v2.2;
                  an HTTP 200 without a record is an answer only with status 1004 — 8888, from 22:50 on 13 Dec 2026,
                  is DBD declining, never “not found” — crawl v2.4)
       --coded    the coded VAT table of the release (tab-separated: juristic id, branch, name, legal form, province,
                  district, subdistrict, …); a head office is branch 00000 and gives the juristic person its area
       --ids      ids.txt of the crawl (the 761,276 juristic persons asked for)
Output --out      build/capital.json: per province, district and subdistrict and for the country — head offices, head
                  offices counted, the sum of their registered capital, and every head office not counted by reason

Rules (AGENTS.md, DATA_METHOD.md §9): registered capital only, never paid-up capital, revenue or value; no figure is
unknown, never 0; a juristic person DBD lists as no longer operating, or a QA flag, stays out of the sum; every figure
carries how many head offices it covers. `complete` is true only when every juristic person asked for has a final row.
Run `python3 -I capital.py --self-test` for the fixture check."""
import argparse, collections, csv, hashlib, io, json, os, sys

HEADER = ['juristic_id', 'http_status', 'found', 'register_capital_thb', 'paid_up_capital_thb', 'status_th', 'type_th',
          'register_date', 'response_ms', 'fetched_at', 'note']
# crawl v2.1 (2026-12-13 21:30) keeps seven more columns of the same answer after `note`; v2 files keep 11 columns
HEADER_V21 = HEADER + ['name_en', 'tsic_code', 'address_no', 'building', 'floor', 'road', 'subdistrict_code']
# 403 is DBD's throttle (13 Dec 2026: about 55 requests a minute, then 403 and dropped connections), never an answer
FINAL = {'200', '400', '404'}
# DBD's only "no such number" (status 1004); HTTP 200 with neither a record nor this code is no answer (crawl v2.4)
NOT_FOUND_NOTE = 'status_1004'


def is_answer(rec):
    if rec['http_status'] not in FINAL:
        return False
    if rec['http_status'] == '200' and (rec['note'] == 'not_json' or (rec['found'] != '1' and rec['note'] != NOT_FOUND_NOTE)):
        return False
    return True
# DBD statuses read as operating; any other status is kept out of the sum with its own name as the reason.
OPERATING = {'ยังดำเนินกิจการอยู่', 'ฟื้นฟู', 'คืนสู่ทะเบียน'}
QA_MIN_THB = 1000                 # tab 44_CAPITAL_QA: under 1,000 baht
QA_PARTNERSHIP_MAX_THB = 1e9      # a partnership above 1,000 million baht
QA_P999_FACTOR = 10               # above ten times the 99.9th percentile of its legal form
PARTNERSHIPS = {'limited_partnership', 'registered_ordinary_partnership'}


def read_results(text):
    rows = csv.reader(io.StringIO(text, newline=''))
    head = next(rows)
    if head not in (HEADER, HEADER_V21):
        raise SystemExit(f'results.csv header differs: {head}')
    last, reads = {}, 0
    for r in rows:
        if not r:
            continue
        if len(r) != len(head):
            continue  # a row cut by a shutdown that the crawl repairs on its next start
        reads += 1
        rec = dict(zip(head, r))
        if is_answer(rec):
            last[rec['juristic_id']] = rec
    return last, reads


def read_coded(path):
    hq, forms, entities = {}, {}, set()
    for line in open(path, encoding='utf-8'):
        f = line.rstrip('\n').split('\t')
        tid, branch, lf, p, dc, sc = f[0], f[1], f[3], f[4], f[5], f[6]
        entities.add(tid)
        forms.setdefault(tid, lf)
        if branch == '00000':
            hq[tid] = (p, dc, sc)
    return hq, forms, entities


def capital_of(rec):
    if rec is None:
        return None, 'pending'
    if rec['http_status'] in ('400', '404') or rec['found'] != '1':
        return None, 'no_dbd_record'
    if rec['status_th'] not in OPERATING:
        return None, 'not_operating:' + (rec['status_th'] or 'unknown')
    try:
        v = float(rec['register_capital_thb'])
    except ValueError:
        return None, 'no_capital_in_record'
    return v, None


def percentile(values, q):
    s = sorted(values)
    if not s:
        return None
    k = (len(s) - 1) * q
    i = int(k)
    return s[i] if i + 1 >= len(s) else s[i] + (s[i + 1] - s[i]) * (k - i)


def build(results_text, coded_path, ids):
    last, reads = read_results(results_text)
    hq, forms, entities = read_coded(coded_path)
    cap, why = {}, {}
    for tid in ids:
        v, reason = capital_of(last.get(tid))
        if reason:
            why[tid] = reason
        else:
            cap[tid] = v
    # QA (values unchanged; flagged ones stay out of the sum)
    by_form = collections.defaultdict(list)
    for tid, v in cap.items():
        by_form[forms.get(tid, '')].append(v)
    p999 = {lf: percentile(vs, 0.999) for lf, vs in by_form.items()}
    for tid, v in list(cap.items()):
        lf = forms.get(tid, '')
        flag = ('qa_under_1000' if v < QA_MIN_THB else
                'qa_partnership_over_1000m' if lf in PARTNERSHIPS and v > QA_PARTNERSHIP_MAX_THB else
                'qa_over_10x_p999' if p999.get(lf) and v > QA_P999_FACTOR * p999[lf] else None)
        if flag:
            why[tid] = flag
            del cap[tid]

    def blank():
        return {'hq': 0, 'counted': 0, 'sumThb': 0.0, 'notCounted': collections.Counter()}
    areas = {'P': collections.defaultdict(blank), 'D': collections.defaultdict(blank), 'S': collections.defaultdict(blank)}
    nat = blank()
    for tid, (p, dc, sc) in hq.items():
        targets = [nat] + [areas[l][c] for l, c in (('P', p), ('D', dc), ('S', sc)) if c]
        for a in targets:
            a['hq'] += 1
            if tid in cap:
                a['counted'] += 1
                a['sumThb'] += cap[tid]
            else:
                a['notCounted'][why.get(tid, 'not_asked')] += 1
    def out(a):
        return {'hq': a['hq'], 'counted': a['counted'], 'sumThb': round(a['sumThb']), 'notCounted': dict(sorted(a['notCounted'].items()))}
    asked = set(ids)
    pending = sum(1 for t in asked if t not in last)
    res = {
        'meta': {'resultsSha256': hashlib.sha256(results_text.encode('utf-8')).hexdigest(), 'resultsRows': reads,
                 'final': len(last), 'asked': len(asked), 'pending': pending, 'complete': pending == 0,
                 'notAskedHeadOffices': sum(1 for t in hq if t not in asked),
                 'askedNotInTable': sum(1 for t in asked if t not in entities),
                 'statuses': dict(collections.Counter(r['status_th'] for r in last.values() if r['http_status'] == '200' and r['found'] == '1').most_common()),
                 'reasons': dict(collections.Counter(why.values()).most_common()),
                 'qa': {'minThb': QA_MIN_THB, 'partnershipMaxThb': QA_PARTNERSHIP_MAX_THB, 'p999Factor': QA_P999_FACTOR,
                        'p999ByForm': {k: v for k, v in sorted(p999.items()) if v is not None}},
                 'operating': sorted(OPERATING),
                 'fetched': [min((r['fetched_at'] for r in last.values()), default=None), max((r['fetched_at'] for r in last.values()), default=None)]},
        'national': out(nat),
        'areas': {f'{l}:{c}': out(a) for l in 'PDS' for c, a in sorted(areas[l].items())},
    }
    return res


def self_test():
    import tempfile
    coded = '\n'.join([
        '0105500000001\t00000\tA\tcompany_limited\t10\t1004\t100401\texact',
        '0105500000001\t00001\tA\tcompany_limited\t11\t1101\t110101\texact',
        '0105500000002\t00000\tB\tcompany_limited\t10\t1004\t100402\texact',
        '0105500000003\t00000\tC\tlimited_partnership\t10\t1004\t\texact',
        '0105500000004\t00000\tD\tcompany_limited\t11\t1101\t110101\texact',
        '0105500000005\t00000\tE\tcompany_limited\t11\t1101\t110101\texact',
        '0105500000006\t00000\tF\tcompany_limited\t11\t1101\t110101\texact']) + '\n'
    results = ','.join(HEADER) + '\n' + '\n'.join([
        '0105500000001,500,,,,,,,10,2026-12-14T06:00:00Z,',                                   # not final: ignored
        '0105500000001,200,1,5000000,5000000,ยังดำเนินกิจการอยู่,บริษัทจำกัด,2000-01-01,10,2026-12-14T06:01:00Z,',
        '0105500000002,200,1,1000000,250000,ร้าง,บริษัทจำกัด,2001-01-01,10,2026-12-14T06:02:00Z,',
        '0105500000003,200,1,300,300,ยังดำเนินกิจการอยู่,ห้างหุ้นส่วนจำกัด,2002-01-01,10,2026-12-14T06:03:00Z,',
        '0105500000004,404,0,,,,,,10,2026-12-14T06:04:00Z,no_record',
        '0105500000005,200,1,2000000,2000000,ยังดำเนินกิจการอยู่,บริษัทจำกัด,2003-01-01,10,2026-12-14T06:05:00Z,',
        '0105500000006,200,0,,,,,,10,2026-12-14T06:06:00Z,status_8888']) + '\n'                # DBD declining: pending
    ids = ['0105500000001', '0105500000002', '0105500000003', '0105500000004', '0105500000005', '0105500000006']
    with tempfile.NamedTemporaryFile('w', suffix='.tsv', delete=False, encoding='utf-8') as fh:
        fh.write(coded)
    r = build(results, fh.name, ids)
    os.unlink(fh.name)
    n = r['national']
    assert n['hq'] == 6 and n['counted'] == 2 and n['sumThb'] == 7000000, n            # paid-up capital never used
    assert n['notCounted'] == {'no_dbd_record': 1, 'not_operating:ร้าง': 1, 'pending': 1, 'qa_under_1000': 1}, n
    assert r['areas']['S:110101'] == {'hq': 3, 'counted': 1, 'sumThb': 2000000, 'notCounted': {'no_dbd_record': 1, 'pending': 1}}
    assert r['areas']['D:1004']['hq'] == 3 and 'S:' not in ''.join(k for k in r['areas'] if k.endswith(':'))
    assert r['meta']['complete'] is False and r['meta']['pending'] == 1 and r['meta']['final'] == 5
    assert r['areas']['P:11']['hq'] == 3                                              # a branch never adds a head office
    print('self-test ok')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--results'); ap.add_argument('--coded'); ap.add_argument('--ids'); ap.add_argument('--out')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if not (a.results and a.coded and a.ids and a.out):
        ap.error('--results, --coded, --ids and --out are required')
    ids = [l.strip() for l in open(a.ids, encoding='utf-8') if l.strip()]
    r = build(open(a.results, encoding='utf-8', newline='').read(), a.coded, ids)
    json.dump(r, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    m, n = r['meta'], r['national']
    print(json.dumps({'complete': m['complete'], 'asked': m['asked'], 'final': m['final'], 'pending': m['pending'],
                      'headOffices': n['hq'], 'counted': n['counted'], 'sumThb': n['sumThb'], 'notCounted': n['notCounted']}, ensure_ascii=False))


if __name__ == '__main__':
    sys.exit(main())
