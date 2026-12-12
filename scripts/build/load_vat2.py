"""Read the 16 re-exported shards (sheet of record, 26 columns) → vat_coded.tsv with the SHEET's area codes."""
import os, openpyxl, glob, collections, time
t=time.time(); out=open('vat_coded.tsv','w',encoding='utf-8'); n=0; c=collections.Counter(); tsic=collections.Counter(); st=collections.Counter()
for f in sorted(glob.glob('raw/r1/vat_P*.xlsx')):
    ws=openpyxl.load_workbook(f,read_only=True).worksheets[0]
    it=ws.iter_rows(values_only=True); h=next(it); ix={k:i for i,k in enumerate(h)}
    for r in it:
        if r[0] is None: continue
        g=lambda k: '' if r[ix[k]] is None else str(r[ix[k]])
        p=g('province_code').replace('TH-','')
        out.write('\t'.join([g('juristic_id'),g('vat_branch_code'),g('taxpayer_name_th').replace('\t',' '),g('source_legal_form'),p,g('district_code'),g('subdistrict_code'),g('area_match'),g('tsic_section'),g('dbd_status'),g('vat_registered_on')[:7]])+'\n')
        n+=1; c[g('area_match')]+=1; c['flag:'+g('row_qa_flag')]+=1; tsic[g('tsic_section')]+=1; st[g('dbd_status')]+=1
out.close()
print(n, dict(c)); print('tsic', tsic.most_common(6)); print('dbd_status', st.most_common(6)); print(round(time.time()-t),'s')
