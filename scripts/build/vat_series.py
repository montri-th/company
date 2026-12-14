#!/usr/bin/env python3
"""The VAT series of data/series.json (`vat`: establishments still listed, by the year their VAT began, head offices and
branches, national and by province) recounted from a coded VAT table (release 0.5.2, company-r4).

The series came from 32B_TS_VAT_ESTABLISHMENTS of the master export; it equals a recount of the company-r3 coded table in
every province and year (one row without a VAT date left out in both). This script checks that equality against the base
table first (it fails on any difference), then writes the recount of the new table, so rows added to the release (the
3,069 bank establishments of company-r4) enter the series the same way.

  python3 -I scripts/build/vat_series.py --base <coded table before> --coded <coded table of the release> --series data/series.json --note "<what changed>"
"""
import argparse, collections, json, sys


def recount(path, years, abbr):
    yi = {y: i for i, y in enumerate(years)}
    nat = {'hq': [0] * len(years), 'br': [0] * len(years)}
    prov = collections.defaultdict(lambda: {'hq': [0] * len(years), 'br': [0] * len(years)})
    left = 0
    for line in open(path, encoding='utf-8'):
        f = line.rstrip('\n').split('\t')
        y = int(f[10][:4]) if f[10][:4].isdigit() else None
        if y not in yi:
            left += 1
            continue
        k = 'hq' if f[1] == '00000' else 'br'
        nat[k][yi[y]] += 1
        if f[4] in abbr:
            prov[abbr[f[4]]][k][yi[y]] += 1
    return nat, dict(prov), left


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', required=True)
    ap.add_argument('--coded', required=True)
    ap.add_argument('--series', required=True)
    ap.add_argument('--index', default='data/index.json')
    ap.add_argument('--note', required=True)
    a = ap.parse_args()
    s = json.load(open(a.series, encoding='utf-8'))
    years = s['vat']['years']
    abbr = {p['code']: p['id'] for p in json.load(open(a.index, encoding='utf-8'))['provinces']}
    nat, prov, left = recount(a.base, years, abbr)
    if nat != s['vat']['national'] or any(s['vat']['byProvince'].get(p) != v for p, v in prov.items()) or set(prov) != set(s['vat']['byProvince']):
        sys.exit('the VAT series of data/series.json is not the recount of the base table')
    nat2, prov2, left2 = recount(a.coded, years, abbr)
    s['vat']['national'] = nat2
    s['vat']['byProvince'] = {p: prov2[p] for p in s['vat']['byProvince'] if p in prov2}
    s['meta'].setdefault('vatRecount', []).append(a.note)
    with open(a.series, 'w', encoding='utf-8') as f:
        f.write(json.dumps(s, ensure_ascii=False, separators=(',', ':')))
    add = {k: sum(nat2[k]) - sum(nat[k]) for k in ('hq', 'br')}
    print(json.dumps({'base rows left out': left, 'new rows left out': left2, 'added': add}, ensure_ascii=False))


if __name__ == '__main__':
    main()
