"""CityMETER · Company — every establishment by area, a name search and the founding years (release 0.4.8).

Owner 2026-12-13 21:05, VERBATIM: “1. นิติบุคคลสามารถแสดง timeseries ตามปีที่จดทะเบียนจัดตั้ง หรือ เลิกกิจการได้ด้วยมั้ย หรือ
ตามวันเวลาที่จด VAT จดเลิก … 3. ทำไมค้นชื่อบริษัทจึงไม่พบหลายแห่ง 4. ในพื้นที่ที่เล็กที่สุดเช่นตำบล ควรจะแสดง รายชื่อนิติบุคคลในนั้นได้
ครบทุกรายชื่อด้วยมั้ย ถ้าทำได้ ขอให้ทำเลย”

  python3 -I scripts/build/lists.py --coded <coded VAT table of the release> --extra <vat_extra.tsv> \
    --index data/index.json --buildings data/buildings.json --companies data/companies.json --out data/lists

--coded      the 11-column table load_vat2.py writes, with the release's area moves (company-r2: 152 khwaeng)
--extra      the same 16 shards read again (scripts/build/README.md): id, branch, vat_registered_on, dbd_status,
             dbd_closure_month, building_raw, tsic_code, tsic_section — joined on id + branch, every row must match
--index      the release's data/index.json: every area's head offices, branches and establishments must equal the lists
--buildings  data/buildings.json: an establishment matched to a place keeps the place's id
--companies  data/companies.json: juristic persons with ten or more establishments (their own national view)

Writes (data/lists):
  meta.json         bundles, the district → bundle map, the search manifest, the number files, founding years
  a/<bundle>.json   every establishment of a group of districts of one province (≤ BUNDLE_ROWS rows, a district whole)
  s/<n>.json        juristic persons by the start of their name (legal-form words removed), ≤ SHARD_ROWS per file
  i/<n>.json        13-digit numbers → bundle, by registrar office (digits 2–3)

The founding year is the Buddhist-era year in digits 5–7 of the 13-digit number (0105537086432 → 2537 → 1994):
DATA_METHOD.md §10 checks it against DBD's founding records (200,292 of 200,293 equal).
"""
import argparse, collections, hashlib, json, os, re, sys, unicodedata

BUNDLE_ROWS = 20000
SHARD_ROWS = 12000
ID_FILE_ROWS = 110000
FORMS = ['company_limited', 'public_company_limited', 'limited_partnership', 'registered_ordinary_partnership']
PRE = ['บริษัท ', 'บริษัท ', 'ห้างหุ้นส่วนจำกัด ', 'ห้างหุ้นส่วนสามัญนิติบุคคล ']
SUF = [' จำกัด', ' จำกัด (มหาชน)', '', '']
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'


def b36(n):
    if n == 0:
        return '0'
    s = ''
    while n:
        n, r = divmod(n, 36)
        s = B36[r] + s
    return s


def norm(s):
    """The search key: NFC, lower case, only Thai letters, marks and digits, Latin letters and digits (js/lists.js#norm)."""
    s = unicodedata.normalize('NFC', s or '').lower()
    return re.sub(r'[^0-9a-zก-๛]', '', s)


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def founded_year(jid):
    """CE year of a DBD registration number (digits 5–7 = Buddhist-era year − 2000), or None for a number of
    another pattern: a Revenue Department number (digits 2–3 '99', foreign companies acting in Thailand), a legal-form
    digit other than 2, 3, 5 or 7, or a year outside 2400–2569 BE (js/lists.js#foundedYear)."""
    if jid[1:3] == '99' or jid[3] not in '2357':
        return None
    be = 2000 + int(jid[4:7])
    if not 2400 <= be <= 2569:
        return None
    return be - 543


def main():
    ap = argparse.ArgumentParser()
    for k in ('coded', 'extra', 'index', 'buildings', 'companies', 'out'):
        ap.add_argument('--' + k, required=True)
    ap.add_argument('--built', default='2026-12-13')
    a = ap.parse_args()

    index = json.load(open(a.index, encoding='utf-8'))
    buildings = json.load(open(a.buildings, encoding='utf-8'))
    companies = json.load(open(a.companies, encoding='utf-8'))
    multi = {c['id'] for c in companies['companies']}
    place_of = {}
    for b in buildings['buildings']:
        for t, br, _k in b['links']:
            place_of.setdefault((t, br), b['id'])

    # ---- read the release's rows, with the extra fields of the same shards ----
    rows = []
    extra = open(a.extra, encoding='utf-8')
    for n, line in enumerate(open(a.coded, encoding='utf-8')):
        c = line.rstrip('\n').split('\t')
        x = extra.readline().rstrip('\n').split('\t')
        if len(c) != 11 or len(x) != 8 or c[0] != x[0] or c[1] != x[1]:
            sys.exit(f'row {n + 1}: the coded table and the extra fields do not line up ({c[:2]} vs {x[:2]})')
        jid, br, name, form, prov, dist, sub = c[0], c[1], c[2], c[3], c[4], c[5], c[6]
        vat = x[2].replace('-', '')
        rows.append({
            # 0.5.2: rows outside the four DBD forms (company-r5: RD-assigned numbers, associations, foreign branches) are f 4
            'id': jid, 'br': br, 'name': name, 'f': FORMS.index(form) if form in FORMS else 4, 'p': prov, 'd': dist, 's': sub,
            'vat': int(vat) if re.fullmatch(r'\d{8}', vat) else 0,
            'close': int(x[4].replace('-', '')[:6]) if re.fullmatch(r'\d{4}-\d{2}.*', x[4] or '') else 0,
            # the RD address's building field, as written ('-' and the like mean none)
            'bld': '' if re.fullmatch(r'[-–—.\s]*|unknown|None', x[5] or '') else x[5],
        })
    if extra.readline():
        sys.exit('the extra table has more rows than the coded table')
    print(f'{len(rows):,} rows')

    # ---- areas: each row in one subdistrict, or its district only, or its province only ----
    prov_by_code = {p['code']: p['id'] for p in index['provinces']}
    def area_of(r):
        if r['s']:
            return int(r['s'])
        if r['d']:
            return int(r['d'])
        if r['p']:
            return int(r['p'])
        return 0
    for r in rows:
        r['a'] = area_of(r)

    # ---- juristic persons ----
    jp = {}
    for r in rows:
        e = jp.get(r['id'])
        if e is None:
            e = jp[r['id']] = {'id': r['id'], 'name': r['name'], 'f': r['f'], 'hq': None, 'rows': []}
        e['rows'].append(r)
        if r['br'] == '00000':
            e['hq'] = r
            e['name'], e['f'] = r['name'], r['f']
    print(f'{len(jp):,} juristic persons')

    def text_of(e):
        """(text, f): the name without its legal-form words when the full name is exactly PRE + text + SUF."""
        name, f = e['name'], e['f']
        if f >= len(PRE):
            return name, f + 10   # no legal-form words to take off: the name stays whole
        pre, suf = PRE[f], SUF[f]
        if name.startswith(pre) and (not suf or name.endswith(suf)) and len(name) > len(pre) + len(suf):
            core = name[len(pre):len(name) - len(suf)] if suf else name[len(pre):]
            if pre + core + suf == name:
                return core, f
        return name, f + 10

    # ---- bundles: districts of one province, whole, in code order, ≤ BUNDLE_ROWS rows ----
    by_district = collections.defaultdict(list)
    for r in rows:
        key = r['d'] or (f'P{r["p"]}' if r['p'] else 'NA')
        by_district[key].append(r)
    prov_order = sorted({r['p'] for r in rows if r['p']}, key=int)
    bundles, district_bundle = [], {}
    for p in prov_order:
        abbr = prov_by_code.get(p) or f'P{p}'
        keys = sorted(k for k in by_district if (k.startswith(p) and len(k) == 4) or k == f'P{p}')
        cur, count = [], 0
        for k in keys:
            n = len(by_district[k])
            if cur and count + n > BUNDLE_ROWS:
                bundles.append((f'{abbr}-{len([b for b in bundles if b[0].startswith(abbr + "-")]) + 1:02d}', cur))
                cur, count = [], 0
            cur.append(k)
            count += n
        if cur:
            bundles.append((f'{abbr}-{len([b for b in bundles if b[0].startswith(abbr + "-")]) + 1:02d}', cur))
    if 'NA' in by_district:
        bundles.append(('NA-01', ['NA']))
    for bi, (_bid, keys) in enumerate(bundles):
        for k in keys:
            district_bundle[k] = bi

    os.makedirs(os.path.join(a.out, 'a'), exist_ok=True)
    os.makedirs(os.path.join(a.out, 's'), exist_ok=True)
    os.makedirs(os.path.join(a.out, 'i'), exist_ok=True)
    for sub in ('a', 's', 'i'):
        for fn in os.listdir(os.path.join(a.out, sub)):
            os.remove(os.path.join(a.out, sub, fn))

    def dump(path, obj):
        data = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(data + '\n')
        return len(data.encode('utf-8')) + 1

    jp_bundle = {}
    sizes = {'a': [], 's': [], 'i': []}
    for bi, (bid, keys) in enumerate(bundles):
        brs = [r for k in keys for r in by_district[k]]
        brs.sort(key=lambda r: (r['a'], r['id'], r['br']))
        table, at = [], {}
        out_rows, bld_names, bld_at, bld, close, places, place_at, place = [], [], {}, {}, {}, [], {}, {}
        for k, r in enumerate(brs):
            e = jp[r['id']]
            if r['id'] not in at:
                at[r['id']] = len(table)
                t, f = text_of(e)
                table.append([r['id'], t, f])
            out_rows.append([at[r['id']], int(r['br']), r['a'], r['vat']])
            if r['bld']:
                if r['bld'] not in bld_at:
                    bld_at[r['bld']] = len(bld_names)
                    bld_names.append(r['bld'])
                bld[str(k)] = bld_at[r['bld']]
            if r['close']:
                close[str(k)] = r['close']
            pl = place_of.get((r['id'], r['br']))
            if pl:
                if pl not in place_at:
                    place_at[pl] = len(places)
                    places.append(pl)
                place[str(k)] = place_at[pl]
            if r['br'] == '00000' or r['id'] not in jp_bundle:
                if r['br'] == '00000' or jp[r['id']]['hq'] is None:
                    jp_bundle.setdefault(r['id'], bi) if r['br'] != '00000' else jp_bundle.__setitem__(r['id'], bi)
        obj = {'v': 1, 'id': bid, 'keys': keys, 'jp': table, 'rows': out_rows}
        if bld_names:
            obj['bn'], obj['b'] = bld_names, bld
        if close:
            obj['c'] = close
        if places:
            obj['pls'], obj['pl'] = places, place
        sizes['a'].append(dump(os.path.join(a.out, 'a', f'{bid}.json'), obj))

    # ---- search shards: one entry per juristic person, by the start of its name key ----
    entries = []
    for e in jp.values():
        t, f = text_of(e)
        hq = e['hq']
        first = hq or sorted(e['rows'], key=lambda r: (r['a'], r['br']))[0]
        area = first['a'] if hq else -max(1, first['a'])
        est = len(e['rows'])
        ent = [t, f, e['id'], area, est]
        if 2 <= est <= 9:
            ent.append(' '.join(str(r['a']) for r in sorted(e['rows'], key=lambda r: r['br']) if r['br'] != '00000'))
        key = norm(t if f < 10 else re.sub(r'^(บริษัท|ห้างหุ้นส่วนจำกัด|ห้างหุ้นส่วนสามัญนิติบุคคล)', '', t))
        entries.append((key or e['id'], ent))
    entries.sort(key=lambda x: (x[0], -x[1][4], x[1][2]))

    def split(group, depth):
        """Prefix groups of at most SHARD_ROWS entries: [(prefix, exact, entries)]."""
        out = collections.OrderedDict()
        for k, ent in group:
            p = k[:depth]
            out.setdefault(p, []).append((k, ent))
        res = []
        for p, g in out.items():
            if len(g) <= SHARD_ROWS or depth >= 8:
                res.append((p, False, g))
            else:
                exact = [x for x in g if len(x[0]) == depth]
                longer = [x for x in g if len(x[0]) > depth]
                if exact:
                    res.append((p, True, exact))
                res.extend(split(longer, depth + 1))
        return res
    groups = split(entries, 1)
    files, manifest, cur, count = [], [], [], 0
    for p, exact, g in groups:
        if cur and count + len(g) > SHARD_ROWS:
            files.append(cur)
            cur, count = [], 0
        manifest.append([p, len(files), 1 if exact else 0])
        cur.extend(ent for _k, ent in g)
        count += len(g)
    if cur:
        files.append(cur)
    for fi, ents in enumerate(files):
        sizes['s'].append(dump(os.path.join(a.out, 's', f'{fi}.json'), {'v': 1, 'n': len(ents), 'e': ents}))

    # ---- 13-digit numbers → bundle, grouped by registrar office (digits 2–3) ----
    by_office = collections.defaultdict(list)
    for jid in jp:
        by_office[jid[1:3]].append(jid)
    id_files, office_file, cur, count = [], {}, [], 0
    for off in sorted(by_office):
        n = len(by_office[off])
        if cur and count + n > ID_FILE_ROWS:
            id_files.append(cur)
            cur, count = [], 0
        cur.append(off)
        count += n
        office_file[off] = len(id_files)
    if cur:
        id_files.append(cur)
    for fi, offices in enumerate(id_files):
        groups7 = collections.defaultdict(list)
        for off in offices:
            for jid in by_office[off]:
                groups7[jid[:7]].append(jid)
        g = {}
        for p7, ids in sorted(groups7.items()):
            ids.sort()
            runs = [int(x[7:12]) for x in ids]
            deltas = [runs[0]] + [runs[k] - runs[k - 1] for k in range(1, len(runs))]
            if any(d <= 0 for d in deltas[1:]):
                sys.exit(f'two numbers share the first 12 digits in {p7}')
            g[p7] = [','.join(b36(d) for d in deltas), ''.join(b36(jp_bundle[x]).rjust(2, '0') for x in ids)]
        sizes['i'].append(dump(os.path.join(a.out, 'i', f'{fi}.json'), {'v': 1, 'g': g}))

    # ---- founding years (head offices by the year of their registration number) ----
    years = list(range(1980, 2027))
    def founded_counts(ids):
        c = collections.Counter()
        for jid in ids:
            y = founded_year(jid)
            c['unknown' if y is None else y if y >= 1980 else 'before'] += 1
        return [c.get(y, 0) for y in years], c.get('before', 0), c.get('unknown', 0)
    hq_ids = [e['id'] for e in jp.values() if e['hq']]
    nat, nat_before, nat_unknown = founded_counts(hq_ids)
    by_prov = collections.defaultdict(list)
    for e in jp.values():
        if e['hq'] and e['hq']['p']:
            by_prov[prov_by_code.get(e['hq']['p'], e['hq']['p'])].append(e['id'])
    founded = {'years': years, 'national': {'hq': nat, 'before': nat_before, 'unknown': nat_unknown}, 'byProvince': {}}
    if sum(nat) + nat_before + nat_unknown != len(hq_ids):
        sys.exit('founding years do not add up to the head offices')
    for p, ids in sorted(by_prov.items()):
        c, b, unk = founded_counts(ids)
        founded['byProvince'][p] = {'hq': c, 'before': b, 'unknown': unk}

    # ---- gates: the lists add up to the release's counts in every area ----
    unit_c = collections.Counter(); dist_c = collections.Counter(); prov_c = collections.Counter(); nosub = collections.Counter()
    for r in rows:
        kind = 'hq' if r['br'] == '00000' else 'br'
        if r['s']:
            unit_c[(r['s'], kind)] += 1
        if r['d']:
            dist_c[(r['d'], kind)] += 1
            if not r['s']:
                nosub[r['d']] += 1
        if r['p']:
            prov_c[(prov_by_code.get(r['p'], r['p']), kind)] += 1
    diffs = []
    u = index['units']
    for i, code in enumerate(u['code']):
        for kind in ('hq', 'br'):
            if unit_c[(code, kind)] != u[kind][i]:
                diffs.append(('S', code, kind, unit_c[(code, kind)], u[kind][i]))
    d = index['districts']
    for i, code in enumerate(d['code']):
        for kind in ('hq', 'br'):
            if dist_c[(code, kind)] != d[kind][i]:
                diffs.append(('D', code, kind, dist_c[(code, kind)], d[kind][i]))
        if nosub[code] != d['nosub'][i]:
            diffs.append(('D', code, 'nosub', nosub[code], d['nosub'][i]))
    for p in index['provinces']:
        for kind in ('hq', 'br'):
            if prov_c[(p['id'], kind)] != p[kind]:
                diffs.append(('P', p['id'], kind, prov_c[(p['id'], kind)], p[kind]))
    if diffs:
        sys.exit(f'{len(diffs)} areas differ from data/index.json, e.g. {diffs[:5]}')
    n_entries = sum(len(f) for f in files)
    if n_entries != len(jp) or len(jp_bundle) != len(jp):
        sys.exit(f'search {n_entries:,} / numbers {len(jp_bundle):,} / juristic persons {len(jp):,} differ')

    meta = {
        'v': 1, 'release': index['meta'].get('release'), 'builtOn': a.built, 'snapshot': index['meta'].get('snapshot'),
        'inputs': {'coded': sha(a.coded), 'extra': sha(a.extra), 'index': sha(a.index), 'buildings': sha(a.buildings)},
        'forms': [[PRE[k], SUF[k]] for k in range(4)],
        'bundles': [b[0] for b in bundles], 'districtBundle': district_bundle,
        'search': {'files': len(files), 'manifest': manifest, 'rows': SHARD_ROWS},
        'ids': {'files': len(id_files), 'office': office_file},
        'multi': sorted(multi),
        'founded': founded,
        'counts': {'rows': len(rows), 'juristic': len(jp), 'withBuilding': sum(1 for r in rows if r['bld']),
                   'dbdClosure': sum(1 for r in rows if r['close']), 'placeLinked': sum(1 for r in rows if (r['id'], r['br']) in place_of),
                   'noVatDate': sum(1 for r in rows if not r['vat'])},
        'gate': {'areas': 'every subdistrict, district and province equals data/index.json (head offices, branches, district-only rows)',
                 'search': len(jp), 'numbers': len(jp_bundle)},
    }
    sizes['meta'] = dump(os.path.join(a.out, 'meta.json'), meta)
    print(json.dumps({'bundles': len(bundles), 'searchFiles': len(files), 'idFiles': len(id_files),
                      'bytes': {k: (sum(v) if isinstance(v, list) else v) for k, v in sizes.items()},
                      'maxBundle': max(sizes['a']), 'maxShard': max(sizes['s']), 'maxId': max(sizes['i']),
                      'counts': meta['counts']}, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
