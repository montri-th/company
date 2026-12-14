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

## Buildings and places (0.2.0–0.4.0)

Run from the work folder that holds `gaz/`, `geom/`, `vat_coded.tsv`, the master export and the company-r2 companion export
(never committed), with the family demos cloned side by side in `<fam>` at the commits to pin.

1. `python3 <repo>/scripts/build/venues.py --links <master export.xlsx> --links2 <companion export.xlsx> --fam <fam> --out build/venues-all.json`
   resolves every venue of 37_BUILDING_LINKS and 40_BUILDING_LINKS_R2 in its own demo (point, names, kind, page, research
   site points, estate or campus outline) and records each demo's commit.
2. `python3 <repo>/scripts/build/footprints.py --venues build/venues-all.json [--reuse <earlier probe>] --out build/footprint-probe-r2.json`
   reads CityMETER Building V4 round each venue point from the production API (`CM_BASE_GLOB` overrides `gaz/base-*.json`);
   since 0.4.0 only to group venues whose points fall in the same piece — the page draws the buildings itself.
3. `python3 <repo>/scripts/build/buildings.py --links <master export.xlsx> --links2 <companion export.xlsx> --venues build/venues-all.json --names vat_coded.tsv --probe build/footprint-probe-r2.json --probe-date YYYY-MM-DD --out <repo>/data/buildings.json`
   writes `data/buildings.json` (rules in `DATA_METHOD.md` §8).

A venue whose point moves in its own demo (0.4.5: Empire Tower, Office commit c978283): check out every demo at the
commit in `meta.venueSources` except the one that moved, run step 1, drop the moved venues from the earlier probe and
pass it to step 2 as `--reuse`, run step 3 with the same `--probe-date`, and compare: only the moved venues may change.
0.4.6 did so for Office 0.6.13 (commit 1ff4355): 16 venues moved, nothing else changed.

## Areas of company-r2

`vat_coded.tsv` with tab 39_SUBDISTRICT_RESOLUTION's `candidate_verified_r2` rows placed in their `resolved_subdistrict_code`
(152 rows, each in the district it already names), then `aggregate.py` and `index.py` with `RELEASE=company-r2` and
`AREA_SUMMARY=<note>`; the gate compares `build/agg.json` with 30_AREA_SUMMARY_R2 of the company-r2 companion export
(0 differences).

Since 0.4.9 the same build also places 0433554000741/00000 in 380803 (district 3808) on the owner's decision of 2026-12-13
10:56 (`how` = `r3_owner_moved_2026-12-13` in `vat_coded.tsv`); 30_AREA_SUMMARY_R2 and 31_YOLK_AREA_GROUPS_R2 of the
companion carry the same move, and the gate compares them again. `lists.py` reads the same coded table.

## Registered capital (prepared in 0.4.8, not on the page)

`python3 -I <repo>/scripts/build/capital.py --results <crawl>/results.csv --coded <coded VAT table of the release> --ids <crawl>/ids.txt --out build/capital.json`
(`DATA_METHOD.md` §9; `--self-test` runs the fixture). The page shows capital only when `meta.complete` is true and the
owner has confirmed the statuses counted as operating. The crawl's `results.csv` has 11 columns (v2) or 18 (v2.1: the
English name, the TSIC code and the head office's address number, building, floor, road and subdistrict after `note`);
the loader reads either.

## Area lists, name search and founding years (0.4.8)

`scripts/build/extract_extra.py` reads the 16 shards again for the fields the coded table leaves out (the full
`vat_registered_on`, `dbd_status`, `dbd_closure_month`, `building_raw`, `tsic_code`, `tsic_section`) → `vat_extra.tsv`,
then

`python3 -I <repo>/scripts/build/lists.py --coded <coded VAT table of the release> --extra vat_extra.tsv --index <repo>/data/index.json --buildings <repo>/data/buildings.json --companies <repo>/data/companies.json --out <repo>/data/lists`

writes `data/lists/` (`DATA_METHOD.md` §10). Its gate: every subdistrict, district and province of the lists equals
`data/index.json`; every juristic person is in the search once and has a bundle for its 13-digit number.

## Registrations and dissolutions by area (0.5.0)

From the company-r2 companion's CSV exports (never committed): 50_TS_DISTRICT_MONTHLY, 51_TS_SUBDISTRICT_YEARLY,
52_TS_AREA_QA and the four parts of the event rows. Run after `series.py`, because it writes the province series of
`data/series.json` from 2022:

`python3 -I <repo>/scripts/build/events.py --district <tab 50.csv> --sub <tab 51.csv> --qa <tab 52.csv> --events <part1.csv> <part2.csv> <part3.csv> <part4.csv> --series <repo>/data/series.json --index <repo>/data/index.json --out <repo>/data/events --built-on YYYY-MM-DD --patch-series <repo>/data/series.json`

writes `data/events/` (`DATA_METHOD.md` §11). It fails when the event rows recounted differ from tab 50 or 51 in any
cell, a code falls outside its province or district, or the subdistricts of a district add up to more than the district.

## Industries of the registrations (0.5.1)

From the event rows v2 (task F of 2026-12-14: the 7 columns of the 0.5.0 parts plus `objective_code` and
`registered_capital_thb`, five CSV parts in Drive, never committed). Run after `events.py`, because it checks its counts
against `data/events`:

`python3 -I <repo>/scripts/build/industry.py --events <part1.csv> <part2.csv> <part3.csv> <part4.csv> <part5.csv> --events-dir <repo>/data/events --index <repo>/data/index.json --out <repo>/data/industry --built-on YYYY-MM-DD`

writes `data/industry/` (`DATA_METHOD.md` §12). It fails when a subdistrict-year, or a district-year without a blank
month, differs from `data/events`, when an event repeats, or when a code falls outside its province or district.

## Areas of company-r4 (0.5.2)

The coded table of company-r3 (`vat_coded.tsv` with tab 39's moves and the Khok Kwang row) plus the 3,069 bank rows of the
companion's 56_VAT_ADDED_R4 in the same 11 columns (`area_match` = `r4_rd_name_triple` or
`r4_rd_name_triple_district_only`), and `vat_extra.tsv` plus the same rows (VAT date, building, `unknown` DBD status and
TSIC). Then `aggregate.py` and `index.py` with `RELEASE=company-r4` and the `AREA_SUMMARY` note, `vat_series.py`
(`--base` the company-r3 table, `--coded` the r4 table) and `lists.py` with the r4 tables. The gate compares the recount
with 30_AREA_SUMMARY_R2 and 31_YOLK_AREA_GROUPS_R2 of the companion after the addition (0 differences).

## Areas of company-r5 (0.5.2)

The company-r4 coded table plus the 16,769 rows of the companion's 57_VAT_ADDED_R5 (`area_match` = `r5_rd_name_triple`,
`r5_rd_name_triple_district_only`, `r5_rd_name_pair_district_only` or `unmatched` (no address in the RD file); legal form `other` unless a DBD
type digit and name say otherwise), with the name the page may show (`name_shown_on_web`: unregistered partnerships and
groups of persons read “(ไม่แสดงชื่อ)”). Then `aggregate.py`, `index.py` with `RELEASE=company-r5`, `vat_series.py`
(`--base` the r4 table) and `lists.py` (rows outside the four forms are f 4, whole names f 14).

## Areas of company-r6 (0.5.6)

The company-r5 coded table with the eight `r5_rd_name_pair_district_only` rows given the subdistrict code of the name
their RD address writes (column 7) and `r5_rd_name_triple` (column 8). Then `aggregate.py` and `index.py` with
`RELEASE=company-r6` and the `AREA_SUMMARY` note, and `lists.py` with the r6 table and the r5 extra table. The VAT series
is by province and country only, so it does not change.

