# CityMETER · Company — data method (company-r1)

## 1. Unit

One establishment = a juristic person's 13-digit taxpayer number + its 5-digit branch number in the Revenue Department's
list of VAT registrants (data.rd.go.th `vat_taxpayeraddress`, file of 13 Nov 2026), as copied into the research sheet
“CityMETER Company Thailand — DBD, VAT & Venue Research Master 2026-12-12” (16 shards NAT-P00…P15, release company-r1).
Branch `00000` is the head office. A juristic person counts once, in the area of its head office. Natural persons are not
in the shards (the sheet keeps juristic legal forms only).

## 2. Checks at build (Observed fact)

| Gate | Result |
| :-- | :-- |
| Rows | 1,027,302 establishments · 761,276 juristic persons · 761,262 head offices · 266,040 branches · 14 juristic persons without a head-office row |
| Keys | every 13-digit number passes its check digit; branch numbers are 5 digits; no number–branch pair repeats |
| Areas | the sheet's own codes: district 1,027,300 rows; subdistrict 1,022,756 rows (exact 1,022,537 + manual 219: the spelling ศรีษะทอง → ศีรษะทอง) |
| Unassigned | 4,546 rows name a district only (mostly old khwaeng names of Bang Bon and Bang Na that were split) — counted in the district and province, never guessed into a khwaeng; 2 rows no district; 1 row no province (0105569079237/00000) |
| Reconciliation | the recount from the 16 shard exports equals the sheet tab 30_AREA_SUMMARY for all 8,441 areas (77 provinces, 928 districts, 7,436 subdistricts): 0 differences · 34_MULTI_BRANCH 1,860 juristic persons = the recount |

## 3. Measures

`hq` head offices · `br` branches · `est` all establishments · `hqMulti` head offices of juristic persons with two or more
establishments. All are counts of the list; the list covers the whole country, so a 0 is a measured 0 of this list.

## 4. Colour and 3D

LDS 0.9.7 `count` family, 41 samples, by rank among the areas on screen (the 77 provinces, or the subdistricts of the open
province). 3D raises the same fills as columns (`fill-extrusion`, opacity 1, colour unchanged); height = √(value / max) ×
260 km for provinces, × 12% of the province's diagonal for subdistricts. Height is a reading aid; the number is in the
label, the panel and the table.

## 5. Time series

- DBD monthly registrations and dissolutions: sheet tab 32_TS_MONTHLY. National Jan 2020–Nov 2026 (83 months, none
  missing; 2020–2021 from DBD's published national reports, from Jan 2022 the monthly event files). Provinces from Jan 2020,
  counted by the head-office province at registration: 2020–2021 from DBD's province aggregates (company-r2 tab
  32C_TS_MONTHLY_2020_2021; Feb 2021 provinces add up to 7,285 new registrations against the national report's 7,265 —
  both kept), from 2022 the event files, where about 1–2% of events a month carry no province and are in the national
  total only. May–Oct 2026 national totals equal DBD's announcements (ChatGPT's check, 36_QA_GATES).
- VAT establishments still listed, by the year their VAT registration was approved: tab 32B_TS_VAT_ESTABLISHMENTS. A
  survivor count, not the number opened each year.
- Benchmark: tab 35_DBD_BENCHMARK — DBD active juristic persons (national 31 Oct 2026; provinces 31 Dec 2025, DBD data
  report 2025) beside the VAT count. Different sources and dates; never a match rate.

## 6. Juristic persons

`data/companies.json`: the 1,860 juristic persons with ten or more establishments (the sheet's 34_MULTI_BRANCH), with
their establishments per province. Top lists in the panel (head offices with the most establishments, juristic persons
with the most branches in an area) are computed from the same shards.

## 7. Outlines

CityMETER production base info (codes, Thai and English names) and outlines (`grocery/info/geom/{uuid}/SUBDISTRICT`),
read 12 Dec 2026, simplified with mapshaper (`interval=20` m in Bangkok, 70 m elsewhere, `keep-shapes`). The province
outlines are the family's file. Outlines are for navigation and reading, not legal boundaries.
