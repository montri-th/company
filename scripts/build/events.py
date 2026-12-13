#!/usr/bin/env python3
"""DBD registrations and dissolutions by district (monthly) and subdistrict (yearly) → data/events/ (release 0.5.0).

Owner 2026-12-13 21:05, VERBATIM: “นิติบุคคลสามารถแสดง timeseries ตามปีที่จดทะเบียนจัดตั้ง หรือ เลิกกิจการได้ด้วยมั้ย …
ในพื้นที่ที่เล็กที่สุดเช่นตำบล … ถ้าทำได้ ขอให้ทำเลย”.

Inputs (CSV exports of the company-r2 companion, written by ChatGPT on 2026-12-13 from DBD DataSet_11_01 and 11_02, the
monthly event files that 32_TS_MONTHLY already counts by province):
  --district   50_TS_DISTRICT_MONTHLY   month, event, province_code, district_code, count
  --sub        51_TS_SUBDISTRICT_YEARLY year, event, province_code, district_code, subdistrict_code, count
  --qa         52_TS_AREA_QA            per month and event: the province total of tab 32, the total here, the match levels
  --events     the event rows (event, event_date, juristic_id, province_code, district_code, subdistrict_code,
               match_level), one or more parts — optional; when given, both tables must equal the events recounted
  --series     data/series.json (tab 32 by province) for the cross-check
  --index      data/index.json (area codes)
Writes data/events/<ABBR>.json (77) and data/events/meta.json. Fails on: an unknown area code, a district outside its
province, a subdistrict outside its district, a negative or non-integer count, a month or year outside the range, a
difference from the recounted events. Differences from tab 32 are printed and written into meta (never hidden).
"""
import argparse, csv, collections, hashlib, json, os, sys

EVENTS = ('registration', 'dissolution')


def read_csv(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def as_count(v, where):
    try:
        n = int(str(v).strip())
    except ValueError:
        sys.exit(f'{where}: count {v!r} is not an integer')
    if n < 0:
        sys.exit(f'{where}: negative count {n}')
    return n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--district', required=True)
    ap.add_argument('--sub', required=True)
    ap.add_argument('--qa', required=True)
    ap.add_argument('--events', nargs='*', default=[])
    ap.add_argument('--series', required=True)
    ap.add_argument('--index', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--built-on', required=True)
    ap.add_argument('--patch-series', default='', help='write data/series.json with the provinces tab 32 left at zero filled from the district table')
    a = ap.parse_args()

    index = json.load(open(a.index, encoding='utf-8'))
    prov_by_code = {p['code']: p for p in index['provinces']}
    dist_codes = set(index['districts']['code'])  # column arrays (js/model.js)
    unit_codes = set(index['units']['code'])

    drows = read_csv(a.district)
    srows = read_csv(a.sub)
    qarows = read_csv(a.qa)

    months = sorted({r['month'].strip() for r in drows})
    first, last = months[0], months[-1]
    # every month between the first and the last (a missing month would be a gap, never a zero)
    y, m = map(int, first.split('-'))
    full = []
    while f'{y:04d}-{m:02d}' <= last:
        full.append(f'{y:04d}-{m:02d}')
        m += 1
        if m == 13:
            y, m = y + 1, 1
    missing = sorted(set(full) - set(months))
    if missing:
        sys.exit(f'months missing from the district table: {missing}')
    months = full
    years = list(range(int(first[:4]), int(last[:4]) + 1))
    mi = {mm: i for i, mm in enumerate(months)}
    yi = {yy: i for i, yy in enumerate(years)}

    # ---- district × month ----
    dist = collections.defaultdict(lambda: [[0] * len(months), [0] * len(months)])
    prov_only = collections.defaultdict(lambda: [[0] * len(months), [0] * len(months)])
    no_province = [[0] * len(months), [0] * len(months)]
    for n, r in enumerate(drows, 2):
        ev = r['event'].strip()
        if ev not in EVENTS:
            sys.exit(f'district row {n}: event {ev!r}')
        pc, dc = r['province_code'].strip(), r['district_code'].strip()
        c = as_count(r['count'], f'district row {n}')
        k = EVENTS.index(ev)
        if not pc and not dc:  # the province name matched no province: in the national total only
            no_province[k][mi[r['month'].strip()]] += c
            continue
        if pc not in prov_by_code:
            sys.exit(f'district row {n}: province {pc!r}')
        if dc:
            if dc not in dist_codes or dc[:2] != pc:
                sys.exit(f'district row {n}: district {dc!r} in province {pc!r}')
            dist[dc][k][mi[r['month'].strip()]] += c
        else:
            prov_only[pc][k][mi[r['month'].strip()]] += c

    # ---- subdistrict × year ----
    sub = collections.defaultdict(lambda: [[0] * len(years), [0] * len(years)])
    for n, r in enumerate(srows, 2):
        ev = r['event'].strip()
        if ev not in EVENTS:
            sys.exit(f'subdistrict row {n}: event {ev!r}')
        pc, dc, sc = r['province_code'].strip(), r['district_code'].strip(), r['subdistrict_code'].strip()
        if sc not in unit_codes or sc[:4] != dc or dc[:2] != pc:
            sys.exit(f'subdistrict row {n}: {pc}/{dc}/{sc}')
        yy = int(r['year'])
        if yy not in yi:
            sys.exit(f'subdistrict row {n}: year {yy}')
        sub[sc][EVENTS.index(ev)][yi[yy]] += as_count(r['count'], f'subdistrict row {n}')

    # ---- consistency: a district's year ≥ the sum of its subdistricts that year (district-only events are the rest) ----
    worse = 0
    for dc in dist:
        for k in (0, 1):
            for yy, j in yi.items():
                dsum = sum(dist[dc][k][mi[mm]] for mm in months if int(mm[:4]) == yy)
                ssum = sum(sub[sc][k][j] for sc in sub if sc[:4] == dc)
                if ssum > dsum:
                    worse += 1
                    print(f'  subdistricts exceed their district: {dc} {EVENTS[k]} {yy}: {ssum} > {dsum}')
    if worse:
        sys.exit(f'{worse} district-years where the subdistricts add up to more than the district')

    # ---- the events recounted (when given) ----
    recount = None
    if a.events:
        rd = collections.Counter()
        rs = collections.Counter()
        rp = collections.Counter()
        seen = set()
        nrows = 0
        hdr = None
        for path in a.events:
            with open(path, encoding='utf-8-sig', newline='') as f:
                rdr = csv.DictReader(f)
                if hdr is None:
                    hdr = rdr.fieldnames
                elif rdr.fieldnames != hdr:
                    sys.exit(f'{path}: header differs from the first part')
                for r in rdr:
                    nrows += 1
                    ev = r['event'].strip()
                    jid = r['juristic_id'].strip()
                    day = r['event_date'].strip()
                    if len(jid) != 13 or not jid.isdigit():
                        sys.exit(f'{path}: juristic_id {jid!r}')
                    key = (ev, jid, day[:7])
                    if key in seen:
                        sys.exit(f'{path}: repeated event {key}')
                    seen.add(key)
                    mm = day[:7]
                    if mm not in mi:
                        sys.exit(f'{path}: event date {day!r} outside {first}–{last}')
                    pc, dc, sc = r['province_code'].strip(), r['district_code'].strip(), r['subdistrict_code'].strip()
                    if dc:
                        rd[(dc, ev, mm)] += 1
                    elif pc:
                        rp[(pc, ev, mm)] += 1
                    if sc:
                        rs[(sc, ev, int(mm[:4]))] += 1
        d_tab = collections.Counter({(dc, EVENTS[k], months[i]): v for dc, arr in dist.items() for k in (0, 1) for i, v in enumerate(arr[k]) if v})
        s_tab = collections.Counter({(sc, EVENTS[k], years[i]): v for sc, arr in sub.items() for k in (0, 1) for i, v in enumerate(arr[k]) if v})
        dd = sum(1 for key in set(d_tab) | set(rd) if d_tab[key] != rd[key])
        ds = sum(1 for key in set(s_tab) | set(rs) if s_tab[key] != rs[key])
        print(f'events recounted: {nrows:,} rows; district-month differences {dd}; subdistrict-year differences {ds}')
        if dd or ds:
            sys.exit('the tables differ from the events recounted')
        recount = {'rows': nrows, 'parts': [os.path.basename(p) for p in a.events], 'partsSha256': [sha(p) for p in a.events]}

    # ---- cross-check with tab 32 (data/series.json, by province) ----
    series = json.load(open(a.series, encoding='utf-8'))['dbd']
    smi = {mm: i for i, mm in enumerate(series['months'])}
    diffs = []
    for pc, p in prov_by_code.items():
        rec = series['byProvince'].get(p['id'])
        if not rec:
            continue
        for k, key in ((0, 'new'), (1, 'closed')):
            for mm in months:
                if mm not in smi:
                    continue
                ref = rec[key][smi[mm]]
                if ref is None:
                    continue
                here = sum(dist[dc][k][mi[mm]] for dc in dist if dc[:2] == pc) + prov_only[pc][k][mi[mm]]
                if here != ref:
                    diffs.append({'month': mm, 'event': EVENTS[k], 'province': p['id'], 'tab32': ref, 'here': here})
    by_me = collections.Counter((d['month'], d['event']) for d in diffs)
    print(f'differences from tab 32 (province × month): {len(diffs)} in {len(by_me)} month-event pairs')
    for (mm, ev), n in sorted(by_me.items()):
        tot32 = sum(d['tab32'] for d in diffs if d['month'] == mm and d['event'] == ev)
        toth = sum(d['here'] for d in diffs if d['month'] == mm and d['event'] == ev)
        print(f'  {mm} {ev}: {n} provinces, tab 32 {tot32:,} vs here {toth:,}')

    # ---- months the QA tab marks as not fully counted (rows whose 13-digit number could not be read) ----
    incomplete = []
    for r in qarows:
        n_bad = int(float(r.get('invalid_juristic_id_rows') or 0))
        if n_bad > 0:
            incomplete.append({'month': r['month'].strip(), 'event': r['event'].strip(), 'rowsNotCounted': n_bad})
            if r['month'].strip() not in mi or r['event'].strip() not in EVENTS:
                sys.exit(f'QA row names an unknown month or event: {r}')

    # ---- per district and year, the events not matched to a subdistrict (counted before any month becomes a gap) ----
    dn = {}
    for dc, arr in dist.items():
        rows = [[0] * len(years), [0] * len(years)]
        for k in (0, 1):
            for yy, j in yi.items():
                dsum = sum(arr[k][mi[mm]] for mm in months if int(mm[:4]) == yy)
                ssum = sum(sub[sc][k][j] for sc in sub if sc[:4] == dc)
                rows[k][j] = dsum - ssum
        if any(rows[0]) or any(rows[1]):
            dn[dc] = rows

    # ---- the province series from 2022 = the district table (the same DBD event files), so a province always equals its
    # districts plus its events that name no district. Found on 2026-12-13: tab 32 had left five provinces at zero from 2022
    # (Lamphun, Lampang, Kamphaeng Phet, Nong Bua Lam Phu, Amnat Charoen; their events sat in its unknown-province row) and
    # differed by one event in a few other cells. The unknown-province row keeps only the events that name no province.
    fixed, changed = [], []
    if a.patch_series:
        sj = json.load(open(a.series, encoding='utf-8'))
        sd = sj['dbd']
        unk = sd.get('unknownProvince')
        for pc, pr in sorted(prov_by_code.items()):
            rec = sd['byProvince'].get(pr['id'])
            if not rec:
                sys.exit(f'series has no province {pr["id"]}')
            here = [[sum(dist[dc][k][mi[mm]] for dc in dist if dc[:2] == pc) + prov_only[pc][k][mi[mm]] for mm in months] for k in (0, 1)]
            zero32 = all((rec[key][smi[mm]] or 0) == 0 for key in ('new', 'closed') for mm in months if mm in smi)
            for k, key in ((0, 'new'), (1, 'closed')):
                for i, mm in enumerate(months):
                    j = smi[mm]
                    if rec[key][j] != here[k][i]:
                        if not zero32:
                            changed.append({'province': pr['id'], 'month': mm, 'key': key, 'tab32': rec[key][j], 'now': here[k][i]})
                        rec[key][j] = here[k][i]
            if zero32 and sum(here[0]) + sum(here[1]) > 0:
                fixed.append({'province': pr['id'], 'registration': sum(here[0]), 'dissolution': sum(here[1])})
        if unk is not None:
            for k, key in ((0, 'new'), (1, 'closed')):
                for i, mm in enumerate(months):
                    unk[key][smi[mm]] = no_province[k][i]
        for it in incomplete:
            key = 'new' if it['event'] == 'registration' else 'closed'
            j = smi[it['month']]
            for rec in sd['byProvince'].values():
                if rec[key][j] is not None:
                    rec[key][j] = None
            if unk is not None:
                unk[key][j] = None
        sd['gaps'] = [{'month': it['month'], 'key': 'new' if it['event'] == 'registration' else 'closed', 'rows': it['rowsNotCounted']} for it in incomplete]
        sj['meta']['dbdProvinceGaps'] = ('Since release 0.5.0 a month the companion QA tab marks as not fully counted is a gap in every province '
            '(the national total keeps DBD\'s figure): ' + ', '.join(f"{it['month']} {it['event']} ({it['rowsNotCounted']:,} rows whose number could not be read)" for it in incomplete))
        sj['meta']['dbdProvinceFix'] = ('Since release 0.5.0 every province from 2022-01 to ' + last + ' is the sum of 50_TS_DISTRICT_MONTHLY of the '
            'company-r2 companion (its districts plus its events that name no district; the same DBD event files as 32_TS_MONTHLY), and the '
            'unknown-province row holds only the events that name no province. Tab 32 had left five provinces at zero (their events in its '
            'unknown-province row): ' + ', '.join(f"{f['province']} {f['registration']:,}/{f['dissolution']:,}" for f in fixed)
            + ' (registrations/dissolutions); it differed in ' + str(len(changed)) + ' other cells: '
            + ', '.join(f"{c['province']} {c['month']} {c['key']} {c['tab32']:g}→{c['now']}" for c in changed))
        with open(a.patch_series, 'w', encoding='utf-8', newline='\n') as f:
            f.write(json.dumps(sj, ensure_ascii=False, separators=(',', ':')))
        left = {key: sum(v for v in unk[key][smi[first]:smi[last] + 1] if v is not None) for key in ('new', 'closed')} if unk else {}
        print(f'series: five-province fill {fixed}; other cells changed {changed}; unknown-province row {first}–{last}: {left}')

    # ---- QA tab: carry its notes for the months it flags ----
    qa_cols = list(qarows[0].keys()) if qarows else []

    # ---- months the QA tab marks as not fully counted (rows whose number could not be read) become gaps, never short bars ----
    for it in incomplete:
        k, i = EVENTS.index(it['event']), mi[it['month']]
        for arr in list(dist.values()) + list(prov_only.values()):
            arr[k][i] = None
    if incomplete:
        print(f'gaps (rows not counted): {incomplete}')

    # ---- write ----
    os.makedirs(a.out, exist_ok=True)
    for fn in os.listdir(a.out):
        if fn.endswith('.json'):
            os.remove(os.path.join(a.out, fn))
    totals = {'registration': 0, 'dissolution': 0}
    files = {}
    for pc, p in sorted(prov_by_code.items()):
        d = {dc: arr for dc, arr in sorted(dist.items()) if dc[:2] == pc}
        s = {sc: arr for sc, arr in sorted(sub.items()) if sc[:2] == pc}
        po = prov_only.get(pc)
        for arr in d.values():
            totals['registration'] += sum(v for v in arr[0] if v is not None)
            totals['dissolution'] += sum(v for v in arr[1] if v is not None)
        obj = {'v': 1, 'p': p['id'], 'months': months, 'years': years, 'incomplete': incomplete, 'd': d, 's': s}
        dnp = {dc: arr for dc, arr in sorted(dn.items()) if dc[:2] == pc}
        if dnp:
            obj['dn'] = dnp
        if po and (sum(v or 0 for v in po[0]) or sum(v or 0 for v in po[1])):
            obj['po'] = po
            totals['registration'] += sum(v for v in po[0] if v is not None)
            totals['dissolution'] += sum(v for v in po[1] if v is not None)
        body = json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n'
        path = os.path.join(a.out, f"{p['id']}.json")
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(body)
        files[p['id']] = len(body.encode('utf-8'))
    meta = {
        'v': 1, 'release': 'dbd-events-r1', 'builtOn': a.built_on,
        'source': 'กรมพัฒนาธุรกิจการค้า DataSet_11_01 (จดทะเบียนตั้งใหม่) และ DataSet_11_02 (จดทะเบียนเลิก) รายเดือน · DBD monthly event files',
        'note': 'every juristic person registered or dissolved at DBD (not only VAT registrants), by the head-office location written in the file of that month; matched by name to the area codes of company-r2',
        'months': months, 'years': years, 'lastMonth': last,
        'yearsPartial': ({str(years[-1]): f'{years[-1]}-01 to {last}'} if not last.endswith('-12') else {}),
        'inputs': {k: {'file': os.path.basename(v), 'sha256': sha(v)} for k, v in (('district', a.district), ('sub', a.sub), ('qa', a.qa))},
        'recount': recount,
        'totals': totals,
        'noProvince': {'registration': sum(no_province[0]), 'dissolution': sum(no_province[1]), 'byMonth': no_province},
        'tab32Differences': diffs,
        'tab32ProvincesFilled': fixed,
        'tab32CellsChanged': changed,
        'incomplete': incomplete,
        'qaColumns': qa_cols,
        'files': files,
    }
    with open(os.path.join(a.out, 'meta.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    print(json.dumps({'months': f'{first}–{last}', 'districts': len(dist), 'subdistricts': len(sub), 'totals': totals,
                      'bytes': sum(files.values()), 'largest': max(files.items(), key=lambda kv: kv[1])}, ensure_ascii=False))


if __name__ == '__main__':
    main()
