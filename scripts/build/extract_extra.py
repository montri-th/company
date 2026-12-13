"""The 16 VAT shards (raw/r1/vat_P*.xlsx, the sheet of record's 26 columns) → vat_extra.tsv, in the order load_vat2.py
reads them: juristic_id, vat_branch_code, vat_registered_on (YYYY-MM-DD), dbd_status, dbd_closure_month, building_raw,
tsic_code, tsic_section. scripts/build/lists.py joins it to the coded table row by row (release 0.4.8)."""
import openpyxl, glob, collections, time
t = time.time(); out = open('vat_extra.tsv', 'w', encoding='utf-8'); n = 0; c = collections.Counter()
for f in sorted(glob.glob('raw/r1/vat_P*.xlsx')):
    ws = openpyxl.load_workbook(f, read_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True); h = next(it); ix = {k: i for i, k in enumerate(h)}
    for r in it:
        if r[0] is None: continue
        g = lambda k: '' if r[ix[k]] is None else str(r[ix[k]]).replace('\t', ' ').replace('\n', ' ').strip()
        row = [g('juristic_id'), g('vat_branch_code'), g('vat_registered_on')[:10], g('dbd_status'), g('dbd_closure_month'), g('building_raw'), g('tsic_code'), g('tsic_section')]
        out.write('\t'.join(row) + '\n'); n += 1
        c['bld' if row[5] else 'nobld'] += 1; c['close' if row[4] else 'noclose'] += 1; c['tsic' if row[6] not in ('', 'unknown') else 'notsic'] += 1
out.close(); print(n, dict(c), round(time.time() - t), 's')
