#!/usr/bin/env python3
"""DBD registrations and dissolutions by industry (TSIC section) and registered capital, by district and subdistrict and
year → data/industry/ (release 0.5.1).

Owner 2026-12-13 23:46, VERBATIM: “ข้อมูลจาก dbd และ rd นอกจากทุนจดทะเบียนแล้วมีอะไรอย่างอื่นที่ควรดึงมาด้วยมั้ย
ที่ส่งเสริม user benefit ของ CityMETER และ Yolk MCP ได้ ถ้าทำได้ก็ทำเลยนะ”.

Input: the event rows v2 (task F, written by ChatGPT on 2026-12-14 from DBD DataSet_11_01 and 11_02): the 7 columns of
the event parts of release 0.5.0 (event, event_date, juristic_id, province_code, district_code, subdistrict_code,
match_level) plus objective_code and registered_capital_thb, in one or more parts.
Rules:
  • objective_code is the 5-digit TSIC 2552 code of the file; a code of 4 digits lost its leading 0 (96 of the 118 such
    codes occur elsewhere in the same files with the 0; DBD defines the field as 5 digits), so a 0 is put in front;
    blank, other lengths and 2-digit prefixes outside TSIC count under X (no industry code)
  • the section is read from the first 2 digits (A 01–03 … U 99)
  • capital is summed in thousand baht, rounded once per area-year; a blank capital is never read as 0 (counted apart)
Checks (the build fails on a difference): every event's 7 columns are unique per (event, id, month) · a subdistrict's
yearly sum over the sections equals data/events s · a district's yearly sum equals the months of data/events d for every
year and event with no blank month · area codes are inside their province and district.
Writes data/industry/<ABBR>.json (77) and data/industry/meta.json.
"""
import argparse, collections, csv, hashlib, json, os, sys

EVENTS = ('registration', 'dissolution')
SECTIONS = 'ABCDEFGHIJKLMNOPQRSTUX'
RANGES = ((1, 3, 'A'), (5, 9, 'B'), (10, 33, 'C'), (35, 35, 'D'), (36, 39, 'E'), (41, 43, 'F'), (45, 47, 'G'),
          (49, 53, 'H'), (55, 56, 'I'), (58, 63, 'J'), (64, 66, 'K'), (68, 68, 'L'), (69, 75, 'M'), (77, 82, 'N'),
          (84, 84, 'O'), (85, 85, 'P'), (86, 88, 'Q'), (90, 93, 'R'), (94, 96, 'S'), (97, 98, 'T'), (99, 99, 'U'))


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def section_of(raw):
    """(section letter, padded?) of a raw objective code."""
    c = raw.strip()
    padded = False
    if len(c) == 4 and c.isdigit():
        c, padded = '0' + c, True
    if len(c) != 5 or not c.isdigit():
        return 'X', padded
    d2 = int(c[:2])
    for a, b, s in RANGES:
        if a <= d2 <= b:
            return s, padded
    return 'X', padded


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--events', nargs='+', required=True)
    ap.add_argument('--events-dir', required=True, help='data/events of release 0.5.0 (the counts to agree with)')
    ap.add_argument('--index', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--built-on', required=True)
    a = ap.parse_args()

    index = json.load(open(a.index, encoding='utf-8'))
    prov = {str(p['code']): p['id'] for p in index['provinces']}
    dcodes = set(str(c) for c in index['districts']['code'])
    ucodes = set(str(c) for c in index['units']['code'])

    meta_ev = json.load(open(os.path.join(a.events_dir, 'meta.json'), encoding='utf-8'))
    years = meta_ev['years']
    yi = {y: i for i, y in enumerate(years)}
    ny = len(years)
    last = meta_ev['lastMonth']
    incomplete = meta_ev.get('incomplete', [])

    cnt_d = collections.defaultdict(lambda: [[0] * ny for _ in range(2 * len(SECTIONS))])
    cnt_s = collections.defaultdict(lambda: [[0] * ny for _ in range(2 * len(SECTIONS))])
    cap_d = collections.defaultdict(lambda: [[0] * ny, [0] * ny])
    cap_s = collections.defaultdict(lambda: [[0] * ny, [0] * ny])
    cap_missing = collections.Counter()
    seen = set()
    padded_n = 0
    sec_total = collections.Counter()
    hdr = None
    nrows = 0
    for path in a.events:
        with open(path, encoding='utf-8-sig', newline='') as f:
            rdr = csv.DictReader(f)
            if hdr is None:
                hdr = rdr.fieldnames
                need = ['event', 'event_date', 'juristic_id', 'province_code', 'district_code', 'subdistrict_code',
                        'match_level', 'objective_code', 'registered_capital_thb']
                if hdr != need:
                    sys.exit(f'{path}: header {hdr} is not {need}')
            elif rdr.fieldnames != hdr:
                sys.exit(f'{path}: header differs from the first part')
            for r in rdr:
                nrows += 1
                ev = r['event'].strip()
                if ev not in EVENTS:
                    sys.exit(f'{path}: event {ev!r}')
                k = EVENTS.index(ev)
                jid, day = r['juristic_id'].strip(), r['event_date'].strip()
                key = (ev, jid, day[:7])
                if key in seen:
                    sys.exit(f'{path}: repeated event {key}')
                seen.add(key)
                y = int(day[:4])
                if y not in yi:
                    sys.exit(f'{path}: year {y}')
                j = yi[y]
                s, pad = section_of(r['objective_code'])
                padded_n += pad
                si = SECTIONS.index(s)
                sec_total[(ev, s)] += 1
                cap_raw = r['registered_capital_thb'].strip()
                cap = None
                if cap_raw == '':
                    cap_missing[ev] += 1
                else:
                    try:
                        cap = float(cap_raw)
                    except ValueError:
                        sys.exit(f'{path}: capital {cap_raw!r}')
                pc, dc, sc = r['province_code'].strip(), r['district_code'].strip(), r['subdistrict_code'].strip()
                if dc:
                    if dc not in dcodes or dc[:2] != pc:
                        sys.exit(f'{path}: district {dc} (province {pc})')
                    cnt_d[dc][k * len(SECTIONS) + si][j] += 1
                    if cap is not None:
                        cap_d[dc][k][j] += cap
                if sc:
                    if sc not in ucodes or sc[:4] != dc:
                        sys.exit(f'{path}: subdistrict {sc} (district {dc})')
                    cnt_s[sc][k * len(SECTIONS) + si][j] += 1
                    if cap is not None:
                        cap_s[sc][k][j] += cap

    # ---- agree with data/events (release 0.5.0) ----
    blank_years = collections.defaultdict(set)   # (district file) years with a blank month per event
    worse = 0
    checked = collections.Counter()
    for pid in sorted(set(prov.values())):
        ev_file = json.load(open(os.path.join(a.events_dir, f'{pid}.json'), encoding='utf-8'))
        months = ev_file['months']
        gap_years = {(g['event'], int(g['month'][:4])) for g in ev_file.get('incomplete', [])}
        for sc, arr in ev_file['s'].items():
            for k in (0, 1):
                for j, y in enumerate(years):
                    mine = sum(cnt_s[sc][k * len(SECTIONS) + si][j] for si in range(len(SECTIONS))) if sc in cnt_s else 0
                    checked['subdistrict-years'] += 1
                    if mine != arr[k][j]:
                        worse += 1
                        if worse <= 10:
                            print(f'  subdistrict {sc} {EVENTS[k]} {y}: industry {mine} vs events {arr[k][j]}')
        for sc in cnt_s:
            if sc[:2] in prov and prov[sc[:2]] == pid and sc not in ev_file['s']:
                worse += 1
                print(f'  subdistrict {sc} has events here but none in data/events')
        for dc, arr in ev_file['d'].items():
            for k in (0, 1):
                for j, y in enumerate(years):
                    if (EVENTS[k], y) in gap_years:
                        blank_years[EVENTS[k]].add(y)
                        continue
                    ref = sum(v for mm, v in zip(months, arr[k]) if int(mm[:4]) == y and v is not None)
                    mine = sum(cnt_d[dc][k * len(SECTIONS) + si][j] for si in range(len(SECTIONS))) if dc in cnt_d else 0
                    checked['district-years'] += 1
                    if mine != ref:
                        worse += 1
                        if worse <= 10:
                            print(f'  district {dc} {EVENTS[k]} {y}: industry {mine} vs events {ref}')
    print(f'checked {dict(checked)}; differences {worse}; years with a blank month (not compared at district level): '
          f'{ {k: sorted(v) for k, v in blank_years.items()} }')
    if worse:
        sys.exit('the industry counts differ from data/events')

    # ---- write ----
    os.makedirs(a.out, exist_ok=True)
    for fn in os.listdir(a.out):
        if fn.endswith('.json'):
            os.remove(os.path.join(a.out, fn))

    def rows_of(cnt):
        out = []
        for si in range(len(SECTIONS)):
            reg, dis = cnt[si], cnt[len(SECTIONS) + si]
            if any(reg) or any(dis):
                out.append([si] + reg + dis)
        return out

    def kbaht(c):
        return [round(v / 1000) for v in c[0]] + [round(v / 1000) for v in c[1]]

    files = {}
    partial = last if not last.endswith('-12') else ''
    for pc, pid in sorted(prov.items()):
        d = {dc: rows_of(cnt_d[dc]) for dc in sorted(cnt_d) if dc[:2] == pc}
        s = {sc: rows_of(cnt_s[sc]) for sc in sorted(cnt_s) if sc[:2] == pc}
        obj = {'v': 1, 'p': pid, 'years': years, 'partial': partial, 'sections': list(SECTIONS), 'incomplete': incomplete,
               'd': d, 's': s,
               'dc': {dc: kbaht(cap_d[dc]) for dc in sorted(cap_d) if dc[:2] == pc},
               'sc': {sc: kbaht(cap_s[sc]) for sc in sorted(cap_s) if sc[:2] == pc}}
        body = json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n'
        with open(os.path.join(a.out, f'{pid}.json'), 'w', encoding='utf-8', newline='\n') as f:
            f.write(body)
        files[pid] = len(body.encode('utf-8'))
    unknown = {ev: sec_total[(ev, 'X')] for ev in EVENTS}
    meta = {
        'v': 1, 'release': 'dbd-industry-r1', 'builtOn': a.built_on,
        'source': 'กรมพัฒนาธุรกิจการค้า DataSet_11_01 (จดทะเบียนตั้งใหม่) และ DataSet_11_02 (จดทะเบียนเลิก) รายเดือน: รหัสวัตถุประสงค์และทุนจดทะเบียน · DBD monthly event files: objective code and registered capital',
        'note': 'TSIC 2552 section from the first 2 digits of the 5-digit objective code; a 4-digit code had its leading 0 put back; capital as registered in the file, in thousand baht, not money invested',
        'years': years, 'lastMonth': last, 'yearsPartial': ({str(years[-1]): f'{years[-1]}-01 to {last}'} if partial else {}),
        'events': {'rows': nrows, 'parts': [os.path.basename(p) for p in a.events], 'partsSha256': [sha(p) for p in a.events]},
        'paddedCodes': padded_n, 'unknownSection': unknown, 'capitalMissing': dict(cap_missing),
        'bySection': {ev: {s: sec_total[(ev, s)] for s in SECTIONS} for ev in EVENTS},
        'checked': dict(checked), 'notComparedAtDistrict': {k: sorted(v) for k, v in blank_years.items()},
        'files': files,
    }
    with open(os.path.join(a.out, 'meta.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
    print(json.dumps({'rows': nrows, 'padded': padded_n, 'unknown': unknown, 'capitalMissing': dict(cap_missing),
                      'districts': len(cnt_d), 'subdistricts': len(cnt_s), 'bytes': sum(files.values()),
                      'largest': max(files.items(), key=lambda kv: kv[1])}, ensure_ascii=False))


if __name__ == '__main__':
    main()
