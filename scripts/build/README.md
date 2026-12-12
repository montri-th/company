# Data build (company-r1)

The page's data files are built from exports of the research sheet, never from the sheet itself while it changes.
Exports are not committed (README of the repository); their SHA-256 are in `data/index.json` `meta`.

1. `fetch_gaz.py` — CityMETER production base info (lv0, lv1 per province): codes and Thai/English names → `gaz/`.
2. `fetch_geom.py` — production outlines (`grocery/info/geom/{uuid}/{PROVINCE|DISTRICT|SUBDISTRICT}`) with receipts → `geom/`.
3. `load_vat2.py` — the 16 shards `CityMETER Company · RD VAT Establishments · NAT-P00…P15 · 2569-11` exported as XLSX
   to `raw/r1/` → `vat_coded.tsv` with the sheet's own `district_code`, `subdistrict_code`, `area_match`.
4. `aggregate.py` — counts per province, district and subdistrict, top lists, juristic persons with ≥ 10 establishments → `build/agg.json`.
5. `frames.py` then `labels.py` — subdistrict outlines per province (mapshaper `interval=20` m in Bangkok, 70 m elsewhere,
   `keep-shapes`) and interior label points.
6. `index.py` — `data/index.json`, `data/frames/<ABBR>.json`, `data/companies.json`.
7. `series.py` — `data/series.json` from the master sheet export (tabs 32_TS_MONTHLY, 32B_TS_VAT_ESTABLISHMENTS,
   35_DBD_BENCHMARK) and the reconciliation gate: every area of 30_AREA_SUMMARY equals the recount (0 differences).

Run with `SITE=<repository root>` from a working folder that holds `gaz/`, `geom/`, `raw/` and `build/`.
