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
| Rows | Since 0.5.2 (company-r5): 1,047,140 establishments · 773,315 entities (761,285 juristic persons of the four DBD forms with 9 banks, §13; 12,030 other VAT registrants, §14) · 773,301 head offices · 273,839 branches · 14 juristic persons without a head-office row (company-r1: 1,027,302 · 761,276 · 761,262 · 266,040) |
| Keys | every 13-digit number passes its check digit; branch numbers are 5 digits; no number–branch pair repeats |
| Areas | the sheet's own codes: district 1,027,300 rows; subdistrict 1,022,756 rows (exact 1,022,537 + manual 219: the spelling ศรีษะทอง → ศีรษะทอง) |
| Unassigned | Since release 0.4.9 (company-r2 with the owner's move of 2026-12-13 10:56): 4,393 rows lack a subdistrict (4,546 in company-r1, mostly old khwaeng names of Bang Bon and Bang Na that were split; 152 placed by evidence and 1 moved on the owner's decision, below): 4,391 name a district only (4,390 old khwaeng of Bang Na and Bang Bon, 1 in Phu Wiang) — counted in the district and province, never guessed into a khwaeng; 1 names a province only (Chon Buri); 1 names no province (0105569079237/00000; in the national total only) |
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
  both kept), from 2022 the event files. Since 0.5.0 every province from Jan 2022 is the sum of its districts and of its
  events that name no district in company-r2 tab 50_TS_DISTRICT_MONTHLY (§11, the same event files): tab 32 had left
  Lamphun, Lampang, Kamphaeng Phet, Nong Bua Lam Phu and Amnat Charoen at zero in every month from Jan 2022 (8,674 of their
  events sat in its unknown-province row) and differed by one event in 7 other cells (`data/series.json` `meta.dbdProvinceFix`).
  The unknown-province row now holds only the 36 registrations that name no province. Nov 2026 dissolutions are blank in
  every province: 549 rows of that month's file carry a number that could not be read (`dbd.gaps`); the national total
  keeps DBD's 2,932. A 12-month figure ends at the last month counted (“12 เดือนถึง ต.ค. 2569”), never adding a blank as
  zero. May–Oct 2026 national totals equal DBD's announcements (ChatGPT's check, 36_QA_GATES).
- VAT establishments still listed, by the year their VAT registration was approved: tab 32B_TS_VAT_ESTABLISHMENTS. A
  survivor count, not the number opened each year.
- Benchmark: tab 35_DBD_BENCHMARK — DBD active juristic persons (national 31 Oct 2026; provinces 31 Dec 2025, DBD data
  report 2025) beside the VAT count. Different sources and dates; never a match rate.

## 6. Juristic persons

`data/companies.json`: the 1,924 entities with ten or more establishments (the sheet's 34_MULTI_BRANCH 1,860, and since 0.5.2 eight banks, §13, and 56 others, §14), with
their establishments per province. Top lists in the panel (head offices with the most establishments, juristic persons
with the most branches in an area) are computed from the same shards. Since 0.4.8 every one of the 761,276 can be
searched and every establishment is listed in its district and subdistrict (§10); the 1,860 keep their national view.

## 7. Outlines

CityMETER production base info (codes, Thai and English names) and outlines (`grocery/info/geom/{uuid}/SUBDISTRICT`),
read 12 Dec 2026, simplified with mapshaper (`interval=20` m in Bangkok, 70 m elsewhere, `keep-shapes`). The province
outlines are the family's file. Outlines are for navigation and reading, not legal boundaries.

## 8. Buildings and places (0.2.0–0.4.0)

Owner 2026-12-12 23:11: proceed with matching offices, venues, shopping centres, hospitals and other sites.

- **Links** (Observed fact within its rule): tab 37_BUILDING_LINKS (company-r1, 7,679 rows, 195 venues of Shopping Center
  and Office) and tab 40_BUILDING_LINKS_R2 (company-r2, written by ChatGPT 13 Dec 2026, 4,157 rows, 170 more venues: office
  3,877 rows · shopping 124 · hospital 67 · hotel 59 · industrial estate 17 · factory 6 · university 5 · school 1 ·
  government office 1) join a VAT establishment to a venue when the registered VAT address carries the venue's building
  name and house number, or a compatible address on the same road, in the same subdistrict; confidence high. The two tabs
  share no row and no venue. Joined by venue id only, never by a name.
- **Points and names** come from each venue's own demo at a pinned commit (`meta.venueSources`; `scripts/build/venues.py`
  lists the file and the address `e=<item>:<key>` of each dataset). 22 venues
  (33 rows) are not drawn: their demo has no point for them, or does not
  carry the id (`meta.links.unresolved`, with the reason).
  A demo's point is fixed in its own sheet and demo, then the venues are rebuilt with that demo's new commit (0.4.5: Empire
  Tower, Office 0.6.11 commit c978283, moved into its tower on the owner's decision of 2026-12-13 10:56; 0.4.6: the 16
  Company places among the 46 offices Office 0.6.12–0.6.13 moved into their own buildings, commit 1ff4355, on the owner's
  “ทำให้ครบ” of 2026-12-13 14:10).
- **Drawing** (0.4.0; owner 2026-12-13 00:47: follow Office or Hospital for 3D map displays; show venues spanning several buildings as campuses or sites where applicable): the file carries no
  shape. The page draws the city's buildings as the family does (`js/massing.js`, read while the map draws), OpenStreetMap
  first since 0.4.3 (Shopping Center's D35; owner 2026-12-13 02:17: reuse the existing 3D building approach; prefer OSM over V4 when OSM offers greater detail): every OSM building, its parts and podium when OSM maps
  them, a default OSM height replaced by the CityMETER Building V4 height of the same building, and a CityMETER Building V4
  building (`data/building-units`) only where no OSM building stands for it or within 20 m of it — or, since 0.4.6 (D36),
  where it holds a place's point that no OSM building holds. The open place is drawn in
  the LDS `map.activeLayer` colour, by the first rule that applies: (1) an industrial estate or a campus — the buildings inside its outline in its
  own dataset (`area.ring`: Industrial Estate `boundaries.geojson`, University `campus.json`); (2) a research site of its
  own demo — the buildings at the site's points (`site.pts`: Shopping Center `venue-sites.json`, Hospital and Hotel
  `siteGroups`, Government Office `sites.json`, Factory `factory-sites.json`); (3) the building its point falls in, every
  piece of it; (4) else the building nearest its pin within 300 m (800 m once), labelled “อาคารใกล้หมุด”, never presented
  as the place's own building. Heights and outlines are the massing's (Inference about the real building's shape; never
  a figure of the dataset).
- **Places** (`scripts/build/footprints.py` reads CityMETER Building V4 round each point once at build, 13 Dec 2026, only
  to group): venues whose points fall in the same piece are one place (CentralWorld and its office tower). 0.3.0 chose a
  shape per venue (the tallest piece within 40 m and similar rules) and so merged One Pacific Place into Two Pacific Place;
  0.4.0 keeps them apart.
- **Result**: 342 places, 11,803 establishments; 75 with a research site (shopping 58 · hospital 12 · hotel 5) and 9 with
  an outline (estate 6 · campus 3). By kind: shopping 179 · office 66 · hospital 54 · hotel 31 · estate 6 · campus 3 ·
  school 1 · government 1 · factory 1.
- **Counts**: a building's figure is the establishments registered for VAT at its address — at least these, not every
  company in the building, never staff, rent or sales. Colour of the pins and the places' key: the LDS `count` family on 41
  samples by the places' establishments, opacity 1; the area columns of 3D step aside from zoom 13 (where the city's
  buildings start) and the areas' colour ends at zoom 14.5, as in Office.
- **Areas of company-r2** (owner 2026-12-13 00:47: update 153 subdistrict rows alongside the companion system next round): tab
  39_SUBDISTRICT_RESOLUTION places 152 district-only rows in a khwaeng of the same district (Bang Na 125, Bang Bon 27;
  high confidence, by the RD address, the venue's operator or an official filing; `release_status` candidate_verified_r2).
  One more (0433554000741/00000) points to a subdistrict of another district: its RD address names ต.โคกกว้าง อ.เมืองบึงกาฬ,
  the district before Bung Khla was split from it (minor district 1 April 1991, district 5 December 1996); today ต.โคกกว้าง is
  380803 in 3808. It stayed at 3801 (`held_district_conflict`) until the owner's decision of 2026-12-13 10:56: move it; since release 0.4.9 it counts in 380803 (3801: 664 → 663 establishments, its district-only rows 1 → 0; 3808:
  39 → 40; 380803: 10 → 11; Bueng Kan unchanged), with Yolk's groups of the same day (Yolk MCP 1.6.67, data
  `yolk-20261213-v25`). The page counts the areas of 30_AREA_SUMMARY_R2 and Yolk
  the groups of 31_YOLK_AREA_GROUPS_R2, released together so they never count an area differently. Gate: the recount with
  the 152 moves equals 30_AREA_SUMMARY_R2 in all 8,441 areas (0 differences), and 31_YOLK_AREA_GROUPS_R2 adds up to it in
  every area; only six khwaeng change (บางนาเหนือ 2,867 → 2,956 · บางนาใต้ 2,306 → 2,342 · บางบอนเหนือ 1,093 → 1,095 ·
  บางบอนใต้ 666 → 672 · คลองบางพราน 1,293 → 1,302 · คลองบางบอน 1,353 → 1,363), with the district-only rows of Bang Na
  (2,042 → 1,917) and Bang Bon (2,500 → 2,473); provinces, districts and the country are unchanged (tab 46_R2_AREA_DIFF).

## 9. Registered capital (tried with company-r2, not shown)

Owner 2026-12-12 23:43: test total registered capital by area for headquarters and branch counts for branches.

- **Source** (Observed fact): ChatGPT matched DBD open data (data.go.th, DGA Open Government License v1.0, and Open DBD)
  to the 761,276 juristic persons by the 13-digit number: tab 42_REGISTERED_CAPITAL, six companion files P1–P6
  (company-r2). A capital is found for 218,834 (28.75 %): 200,293 from a founding record (the capital at founding,
  “ทุน ณ จดตั้ง”, not today's registered capital), 18,478 from a dissolution record (2022–2026), 63 from a registry read. Claude's recount by head-office area equals tab 43_CAPITAL_AREA_SUMMARY in all 8,321
  areas with head offices (0 differences): 1,407,309,568,827 baht over 218,833 head offices.
- **Coverage** (Observed fact): 23.05 % (Trat) to 39.89 % (Prachin Buri) of head offices by province; Bangkok 23.66 %.
  The founding records found are of 2015–2016 and 2022–2026 only (13,185 · 15,651 · 35,182 · 39,137 · 39,403 · 34,950 ·
  22,784 by year), so juristic persons founded in 2017–2021 or before 2015 have no capital here.
- **QA** (tab 44_CAPITAL_QA, flags only, values unchanged): 18,478 dissolution records, 14 capitals under 1,000 baht,
  10 above ten times the 99.9th percentile of their legal form, 1 partnership above 1,000 million baht. Without the flagged
  ones: 200,334 head offices, 1,291,505,971,669 baht (26.3 % of head offices).
- **Inference**: a map of these sums shows mostly where companies were founded in 2015–2016 and 2022–2026, not the
  registered capital of an area's head offices; as the lead measure it would overstate what is known. Nothing of it is on
  the page. Options for the owner: (a) complete the capital of every juristic person from a source that allows reuse,
  then show it as the head offices' lead measure; (b) show it now with its scope in the name — the capital of juristic
  persons founded in 2022–2026 by head-office area; (c) show the found capital with its coverage beside every figure.
- **Owner's choice** (2026-12-13 00:47: option ก requires reusable capital data for every entity before prioritising that measure.
  Next: a pilot of a reusable source on 1,000 juristic persons without a capital and 200 with one (company-r2 tab
  47_CAPITAL_SOURCE_PILOT); a full read only after Claude approves the pilot; the head offices' lead measure on the LDS
  `price` scale once every juristic person has a figure or a stated reason it has none.
- **Full read** (owner 2026-12-13 14:10: proceed as recommended): a script on the owner's computer reads the DBD Open
  API for all 761,276 juristic persons (about one a second, 9–11 days; it pauses and stops by itself when DBD keeps
  answering 429; resumable). Its `results.csv` is not committed. Version 2.1 (13 Dec 2026, before the first run) keeps
  seven more fields of the same answer: the English name, the business objective (TSIC code) and the head office's
  address number, building, floor, road and subdistrict code — for English names and search, and for linking head
  offices to buildings; the loader reads files of either version. Version 2.2 (13 Dec 2026 22:15, after the first 20
  minutes on the owner's computer): DBD answered about 55 requests a minute and then 403 or dropped connections until
  it rested (95 records, 78 answers 403 and 51 dropped connections in the first 237 calls); a 403 is now a throttle,
  never an answer — the script rests 3 minutes (doubling to 30), reads the number again and keeps at least 1.5 s between
  requests (13–15 days in all).
- **Loader** (prepared 2026-12-13, release 0.4.8; nothing on the page yet): `scripts/build/capital.py` keeps each juristic
  person's last final row (HTTP 200, 400 or 404; a 403 is DBD's throttle, read again — crawl v2.2), sums the registered capital of head offices by the head office's
  province, district and subdistrict, and counts every head office it leaves out by reason: no DBD record, not
  operating (the DBD status, kept by name: ร้าง, เลิก, เสร็จการชำระบัญชี, ล้มละลาย, พิทักษ์ทรัพย์เด็ดขาด …;
  operating = ยังดำเนินกิจการอยู่, ฟื้นฟู, คืนสู่ทะเบียน — to confirm with the owner before the measure is shown), a QA flag
  (under 1,000 baht; a partnership above 1,000 million; above ten times the 99.9th percentile of its legal form), or not
  read yet. `complete` is true only when every juristic person asked for has a final row. Paid-up capital is read but
  never summed. Dry run on the 1,200 juristic persons of the pilot (Observed fact): 959 counted, 240 not operating (ร้าง
  187, เสร็จการชำระบัญชี 20, เลิก 17, ล้มละลาย 11, พิทักษ์ทรัพย์เด็ดขาด 5), 1 answered 403 (then read as not in DBD's registry; since crawl v2.2 a 403 is DBD's throttle and the number
  is read again; since crawl v2.4 an HTTP 200 without a record is an answer only with status 1004 — from 22:50 on 13 Dec 2026
  DBD answered status 8888 to every request, which crawl v2.2 had written as not found for 948 numbers, read again); `--self-test` checks the
  rules on a fixture.

## 10. Every establishment by area, a name search and founding years (0.4.8)

Owner 2026-12-13 21:05: show incorporation and dissolution years or VAT registration and cancellation dates as time series; list linked establishments per building in Office; investigate missing company search results; list every entity at the smallest geographic level where feasible

- **Why the search missed names** (Observed fact): up to 0.4.6 the search box knew the provinces, districts and
  subdistricts and only the 1,860 juristic persons with ten or more establishments (`data/companies.json`), 0.24 % of
  the 761,276.
- **Files** (`scripts/build/lists.py` from the release's coded table, joined row by row to the same 16 shards read again
  by `scripts/build/extract_extra.py`): `data/lists/a/` — 116 bundles, every establishment of a group of whole districts
  of one province, at most 20,000 rows (a larger district stands alone: Bang Phli 1103, 24,472): the number and the
  registered name (legal-form words split off only when the name is exactly prefix + text + suffix), the branch, the
  area (a subdistrict; the district for the 4,391 district-only rows; the province for the one row that names only a
  province; the row that names no province has a bundle of its own and is found by its name or number), the VAT approval date, the RD
  address's building field (80,119 rows; “-” and blanks mean none), DBD's dissolution month where the sheet has one
  (19,555 rows) and the place of `data/buildings.json` (11,803). `data/lists/s/` — 76 files, one entry per juristic
  person (name, legal form, number, head-office area, establishments, and the areas of its branches when it has 2–9),
  in the order of a name key (NFC, lower case, Thai letters, marks and digits and Latin letters and digits only,
  legal-form words removed), at most 12,000 entries a file; `meta.json` names the key prefixes of each file.
  `data/lists/i/` — 6 files, 13-digit number → bundle, by registrar office (digits 2–3), running numbers delta-coded in
  base 36. 199 files, 164 MB (37 MB gzip). The page reads one bundle for the district or subdistrict it opens and one
  search file for the name typed, never at start.
- **Gate** (build, 0 differences): every subdistrict, district (with its district-only rows) and province of the bundles
  equals `data/index.json` in head offices and branches; 761,276 search entries, each once; every number resolves to a
  bundle that holds it. `tests/lists.test.js` checks Silom 100402 and Bang Na 1047 again, the routing of every 97th
  search entry, the order of the keys and a sample of numbers.
- **Search**: the start of a name, legal-form words aside at either end (บริษัท, บจก, บมจ, ห้างหุ้นส่วนจำกัด, หจก, จำกัด,
  (มหาชน) …), or the 13 digits; ten hits, most establishments first, with the number of names that start the same; a
  start shared by too many names asks for more letters. A word inside a name is found by the filter of an area's list
  (name, building or number), not by the country-wide search. The RD file names juristic persons in Thai only; English
  names come with the DBD read (§9, version 2.1).
- **Founding year** (Inference, checked): digits 5–7 of a DBD registration number are the Buddhist-era year of
  registration (0105537086432 → 2537 → 1994). Against tab 42's 200,293 founding records (2015–2016 and 2022–2026) the
  rule gives the same year for 200,292. A number of another pattern gives no year: 316 Revenue Department numbers
  (digits 2–3 “99”, foreign companies acting in Thailand) and 63 others (a legal-form digit other than 2, 3, 5 or 7, or a
  year outside 2400–2569 BE) — 379 head offices. A company that became a public company counts from its public-company
  number. The page says “จากเลขทะเบียน” and counts head offices still registered for VAT: survivors, not the number
  founded each year. DBD's registration date from the read of §9 replaces the rule where it answers.
- **Series by area**: a district or a subdistrict draws from its own rows the establishments by the year VAT began
  (head offices and branches, 1992–2026; 1992 includes those registered when VAT began) and its head offices by founding
  year (1980–2026; earlier and no-year counts in words). The country and the provinces draw founding years from
  `meta.json` beside the DBD monthly series of §5.
- **Not available** (Observed fact): the RD file lists the registrants of 13 Nov 2026 only, so it has no VAT
  deregistration date; DBD's monthly registrations and dissolutions are counted by province (§5). ChatGPT was asked on
  13 Dec 2026 whether earlier RD files or a list of deregistrations exist and which address level DBD's monthly files
  carry, before any series of VAT deregistrations or of dissolutions below the province.

## 11. Registrations and dissolutions by district and subdistrict (0.5.0)

Owner 2026-12-13 21:05: show company time series by formation and dissolution year or VAT registration and cancellation date; cover areas down to subdistricts where feasible

- **Source** (Observed fact): DBD's monthly files of new registrations (DataSet_11_01) and dissolutions (DataSet_11_02),
  Jan 2022–Nov 2026 — the files tab 32 counts by province. Each row names the head office's subdistrict, district and
  province as written in that month's file. ChatGPT matched the names to the area codes of company-r2 on 2026-12-13 and
  wrote the companion's 50_TS_DISTRICT_MONTHLY (60,168 rows), 51_TS_SUBDISTRICT_YEARLY (46,924) and 52_TS_AREA_QA (118),
  and the 526,670 event rows (event, date, number, codes, match level) as four CSV parts in Drive (not committed; SHA-256
  in `data/events/meta.json`).
- **Unit**: one registration or dissolution of a juristic person at DBD (one per event, number and month) — every juristic
  person registered there, not only VAT registrants. Never add it to the VAT counts of the page.
- **Matching** (Observed fact, recounted from the event rows): registrations 416,397 — 415,459 to a subdistrict (99.77 %),
  813 to a district only, 89 to a province only, 36 to no province; dissolutions 110,273 — 109,666 to a subdistrict
  (99.45 %), 602 to a district only, 5 to a province only. The 1,415 district-only events sit in 53 districts, most in
  Bang Na 1047 and Bang Bon 1050, whose old khwaeng names match no khwaeng of today (the VAT file has the same gap, §2).
- **Gate** (build, `scripts/build/events.py`, 0 differences): the event rows recounted equal tab 50 in every district-month
  and tab 51 in every subdistrict-year; every code sits in its province and district; a district's subdistricts never add
  up to more than the district in a year; months run without a gap.
- **Months the files could not fully count** (52_TS_AREA_QA): Nov 2026 dissolutions — 549 rows carry a number in exponent
  form and cannot be counted once each, so the month is blank (null) in every district and province, never a short bar or
  zero; the subdistricts' 2026 count holds the readable rows only and reads “at least”. Dec 2022 dissolutions: the file has
  5,784 rows against DBD's national total of 4,669, kept as in the file. Oct 2023, Nov 2023 and Sep 2024: the provinces add
  up to one registration fewer than DBD's national total.
- **Files**: `data/events/<ABBR>.json`, one a province (77, 571 KB in all, the largest Bangkok 27 KB): `months`
  (2022-01 … 2026-11), `years` (2022 … 2026), `incomplete`, `d` (district → [registrations by month, dissolutions by
  month]), `s` (subdistrict → [by year, by year]), `po` (the province's events that name no district), `dn` (district →
  its events that name no subdistrict, by year); `data/events/meta.json` (inputs and their SHA-256, the recount, totals,
  the differences from tab 32). Written only by `scripts/build/events.py`, which also writes the province series of
  `data/series.json` from 2022 (§5). The page reads one province file when a district or subdistrict opens.
- **Page**: a district draws its months (registrations above the axis, dissolutions below, the blank month marked) and the
  last 12 counted months against the 12 before; a subdistrict draws its years with the value on each bar, the partial year
  marked * (Jan–Nov 2026), the last full year against the year before, and how many events of its district name no
  subdistrict. The notes say every juristic person at DBD, not only VAT registrants, and where the location comes from.
- **Limits**: matched by name, not geocoded; the location is the head office written in the file of that month (a later
  move does not change an earlier event); a dissolution counts where the file writes the head office at dissolution; no
  capital (§9).

## 12. Industries and registered capital of the registrations and dissolutions (0.5.1)

Owner 2026-12-13 23:46: add useful DBD and RD fields beyond registered capital where feasible for both products

- **Source** (Observed fact): the same 526,670 event rows as §11, with the objective code (รหัสวัตถุประสงค์) and the
  registered capital (ทุนจดทะเบียน) of DBD's monthly files added by ChatGPT on 2026-12-14 (task F, five CSV parts in
  Drive, not committed; SHA-256 in `data/industry/meta.json`). Claude checked the parts on 2026-12-14 00:25: the first 7
  columns equal the 0.5.0 parts in every row and order; every row has a numeric capital (one dissolution reads 0).
- **Industry**: the TSIC 2552 section from the first 2 digits of the 5-digit objective code (A 01–03 … U 99). 5,456 rows
  carry 4 digits: the leading 0 was lost (96 of their 118 codes occur with the 0 in the same files, covering 5,378 rows;
  DBD defines the field as 5 digits), so the 0 is put back — all land in A and B (Inference with that evidence). 37 rows
  have no usable code (35 blank, 2 outside the TSIC ranges) and show apart as “no industry code”.
- **Capital**: as registered in the file, summed per area and year in thousand baht and shown in million baht — not money
  invested, not turnover; a sum can be driven by a few large registrations. Nationally, registrations: 2022 429,829 ·
  2023 562,423 · 2024 285,745 · 2025 264,245 · Jan–Nov 2026 235,105 million baht.
- **Gate** (build, `scripts/build/industry.py`, 0 differences): every subdistrict-year (73,310) and every district-year
  without a blank month (8,352) adds up over the sections to `data/events`; Nov 2026 dissolutions are blank by month in
  §11, so a district's 2026 dissolutions here hold the readable rows and read “at least”, as a subdistrict's do.
- **Files**: `data/industry/<ABBR>.json`, one a province (77, 1.99 MB in all, the largest Bangkok 123 KB): `years`,
  `partial`, `sections` (A … U, X), `incomplete`, `d` / `s` (district / subdistrict → rows [section index, registrations
  by year ×5, dissolutions by year ×5], sections without events left out), `dc` / `sc` (→ [capital of registrations by
  year ×5, of dissolutions ×5], thousand baht); `meta.json` (parts and SHA-256, padded codes, rows without a code, counts by
  section, the checks). The page reads one province file when a district or subdistrict opens.
- **Page**: year buttons (the latest by default, 2026 marked *), a table of the 8 sections with the most registrations,
  the rest together and the rows without a code apart, with a total; bars in the registration and dissolution colours of
  the chart above (the numbers carry the reading); the capital line; notes on the code, the capital and the partial year.
- **Limits**: the objective is what the founders wrote at registration, not the business carried on today; one section a
  juristic person; matched by name to the area as §11.

## 13. Banks left out by the first name rule (0.5.2, company-r4)

Claude asked on 2026-12-14 at 00:43: “ให้พี่เติมสาขาธนาคาร 3,079 แห่งเข้าชุดข้อมูล company แล้วขึ้นเว็บพร้อม Yolk ในรอบถัดไปไหม?” — owner at 00:52: add 3,079 bank branches to Company and publish both updates together next round

- **Finding** (Observed fact): the two RD files of 13 Nov 2026 that company-r1 was built from (SHA-256 recorded in the
  master's 05_SOURCES rows 24–25 and equal to the files downloaded again on 2026-12-14) hold 20,415 juristic number–branch
  keys that company-r1 lacks; every company-r1 row but one is in them. company-r1 kept only names written with one of the
  four DBD legal forms and a valid check digit (12_NATIONAL_PLAN row 15; the national architecture note gives 1,204,751
  rows → 1,204,512 valid keys → 1,027,302 kept), so names starting with “ธนาคาร” fell out while UOB, registered as
  “บริษัท ธนาคารยูโอบี”, is in (Inference from that rule and the rows).
- **Added**: the 3,069 establishments of the 9 Thai public banks (13 digits starting 0, 4th digit 7, name starting
  “ธนาคาร”; 9 head offices, all in Bangkok; 3,060 branches in 77 provinces), as public limited companies.
- **Areas**: each row takes the codes the release already gives the same RD province–district–subdistrict names (the
  majority where a name triple carries more than one code: 5 triples); 3,064 rows reach a subdistrict, 5 the district only
  (Bang Na 1047: 3, Bang Bon 1050: 2 — old khwaeng names, as §2). `unassigned.subdistrict` 4,393 → 4,398.
- **Then added** (§14): 11 establishments of 9 foreign bank branches (numbers starting 0100; not one of the four forms),
  the RD-assigned numbers 0992–0994, associations and others.
- **Gate**: the recount of the r4 coded table equals the companion's 30_AREA_SUMMARY_R2 and 31_YOLK_AREA_GROUPS_R2 after
  ChatGPT added the same rows (tab 56_VAT_ADDED_R4); before the addition the recount of company-r3 equalled both tabs
  (fingerprints of 8,349 and 33,871 non-empty rows). The VAT series of `data/series.json` is recounted from the same table
  (`scripts/build/vat_series.py`, which first checks that the old series equals the recount of company-r3).
- **Order**: Yolk MCP carries the same rows first; the page follows (as 0.4.9).
- **Changes on the page**: Bangkok 354,567 → 355,430 establishments; public limited companies with a head office
  1,448 → 1,457; juristic persons with ten or more establishments 1,860 → 1,868; the banks appear in the lists, the search
  and the top branch lists of their areas. The registered capital crawl lists the 9 numbers at the end of `ids.txt`
  (761,285).

## 14. VAT registrants outside the four DBD forms (0.5.2, company-r5)

Claude asked on 2026-12-14 at about 01:25: “จะเติมกลุ่มเหล่านี้ด้วยไหม: สาขาธนาคารต่างประเทศ 11 แห่ง · เลขที่กรมสรรพากรออกเอง 0992–0994 (ข้อมูลของ ChatGPT บอกว่า 0993 เป็นนิติบุคคล แต่ 0992 กับ 0994 ไม่ใช่) · สมาคมและหอการค้า” — owner at 01:41: include VAT registrants outside the 4 DBD forms

- **Candidates** (Observed fact): the 17,230 keys of the same RD files that company-r4 lacks (13 digits starting 0, not
  0991 — foreigners, natural persons, never in); every number passes its check digit.
- **People's names stay out** (the standing rule: no natural person is stored or published): a personal title or rank
  as a word (นาย, นาง, นางสาว, น.ส., ด.ช., ด.ญ., จ.ส.อ. and the like, MR, MRS, MISS, MS; not นายจ้าง, นายหน้า, นายทุน,
  นายทะเบียน, นายกสมาคม, นายกเทศมนตรี, นายอำเภอ, นายช่าง) 295 rows; a married couple (คู่สมรส) 99; in 0992 two or more
  names joined by “และ” (not community enterprises, groups or cooperatives) 65; no name 2. A rule on words cannot find a
  person's name written without a title, so the page shows no name for unregistered partnerships and groups of persons
  (0992 names starting ห้างหุ้นส่วนสามัญ or คณะบุคคล: 4,603 rows read “ห้างหุ้นส่วนสามัญ (ไม่แสดงชื่อ)” or “คณะบุคคล
  (ไม่แสดงชื่อ)” in the lists, and the search does not find them by name); the sheet keeps the registered name.
- **Added**: 16,769 establishments of 12,030 entities (each with its head-office row): 0994 5,941 (cooperatives, state
  enterprises such as PEA 1,008, TOT 624, SRT 462, PWA 249, government units, trusts), 0993 5,270 (joint ventures 4,069,
  associations 416, foundations 187, foreign companies, the Islamic Bank 83, the Federation of Thai Industries 51,
  airlines), 0992 4,895 (unregistered partnerships 3,442, groups of persons 1,162, community enterprises 237), others 652
  (associations, chambers, foreign companies) and 11 foreign bank branches.
- **Form**: “other — not one of the four DBD forms”, except 141 rows of other prefixes whose 4th digit is a DBD type
  (5, 7, 3, 2) and whose name starts with that form's word: company_limited 126, limited_partnership 13,
  public_company_limited 2. The page's legal-form bar shows the others apart (11,904 head offices nationally); a card of
  such an entity reads “ผู้ประกอบการที่จด VAT · อื่น ๆ”, not “นิติบุคคล”; the list keeps the whole name (f 14).
- **Areas**: as §13 on the company-r4 rows: 16,536 to a subdistrict, 111 to a district by the three names, 8 to a district
  by the province and district names, 114 with no address in the file (and no VAT date) in the national total only.
  `unassigned` = province 115, district 116, subdistrict 4,631.
- **Gate**: the recount of the r5 coded table equals the companion's 30_AREA_SUMMARY_R2 and 31_YOLK_AREA_GROUPS_R2 after
  ChatGPT added the same rows (tab 57_VAT_ADDED_R5); the VAT series is recounted (`vat_series.py`, base company-r4;
  115 rows without a VAT date stay out).
- **Limits**: the RD files list VAT registrants still registered on 13 Nov 2026; a state enterprise or a cooperative
  counts each VAT branch, which is not a count of offices open to the public; these entities have no DBD founding year.

## 15. Eight rows placed in their subdistricts (0.5.6, company-r6)

- **Decision**: the owner, 2026-12-14 19:59: approved assigning subdistrict codes to the 8 records, on Claude's proposal to give subdistrict codes to the
  eight rows of company-r5 that the name match left at the district.
- **Why they were left out**: their RD address names a subdistrict that exists (ธารน้ำทิพย์ 950205, ในวงใต้ 850207, โคกใหญ่
  420805 ×2, เขาน้อย 210704, นาคอเรือ 501606, บ้านบาก 490305, บางชะนี 140515), but none of these subdistricts had a row
  before, and r5's name match looked only among subdistricts that had rows (`r5_rd_name_pair_district_only`).
- **Change**: the eight rows take the subdistrict code of the name inside their district and `area_match`
  `r5_rd_name_triple`; nothing else changes. Districts, provinces and the country keep their totals; seven subdistricts
  go from 0 to 1 (โคกใหญ่ 2); the seven districts no longer have rows placed only in the district, so their subdistricts
  read without the “at least” line. `unassigned` = province 115, district 116, subdistrict 4,623.
- **Gate**: the companion's tab 57_VAT_ADDED_R5 after ChatGPT's edit, and tabs 30_AREA_SUMMARY_R2 and
  31_YOLK_AREA_GROUPS_R2, equal the recount of the r6 coded table (tab 30: 8,356 areas with a count; tab 31: 40,236
  groups with a count); Yolk MCP carries the same rows before the page goes out.

## 16. Where registrations rise and fall — the trend files (0.6.0)

At the owner's request (2026-12-24): the page opens on the direction of new registrations, and every area level reads the
family's trend panel.

- **Files**: `data/trend/companies.json` — the family contract `citymeter-trend/1`, measure `companies`, a flow of two
  parts (`new` จดใหม่, `dissolved` เลิก), the country and the 77 provinces, Jan 2020–Nov 2026 (78 areas, 12,948 points);
  `data/trend/companies-district-readings.json` — `citymeter-company-readings/1`, the reading of each of the 928
  districts (`[new.latest, new.base, new.state, dissolved.latest, dissolved.base, dissolved.state]`, the months compared
  stated once in `windows`), so the country view can colour and rank districts without reading 77 files. Both are written
  only by `scripts/build/trend.mjs` from `data/series.json`, `data/events/` and `data/index.json` (no network);
  `--check` builds them again and compares the bytes.
- **Source and unit** (Observed fact, as §5 and §11): every juristic person registered or dissolved at DBD, not only VAT
  registrants, in the province and district of the head office at registration. Never add it to a VAT count. The country
  keeps DBD's national totals (2020–2021 from the monthly reports, from Jan 2022 from the monthly event files); a province
  reads the department's provincial totals in 2020–2021 and, from Jan 2022, its districts plus its events that name no
  district; a district has months from Jan 2022 (`data/events`).
- **Reading rule** (the shared module `js/shell/trend.js`, rule `monthly-12v12`): the latest 12 months against the 12
  before, only the months measured in both years, at least 22 of the 24 measured; a change within ±2 % is “flat”; a
  percentage only between two positive counts. Each part is read to its own last counted month: registrations to Nov 2026
  (Dec 2025–Nov 2026 against Dec 2024–Nov 2025); the dissolutions of provinces and districts to Oct 2026 (Nov 2025–Oct
  2026 against Nov 2024–Oct 2025) because Nov 2026 is blank there (§11); the country's dissolutions keep DBD's national
  figure to Nov 2026. Beside a province, the country is read over the province's own months.
- **A district is read as its province is**: the page turns a province's months file into the same contract in memory
  (`js/trend-data.js` `eventsTrendDoc`); the province of that document equals the province of the trend file in every
  month from Jan 2022 and in its reading (`tests/trend-view.test.js`).
- **Small base (this page's rule)**: where the 12 months before held fewer than 20 (`PCT_MIN_BASE`), an area carries no
  percentage, no colour (LDS EVID-05 `suppressed`: the soft surface with a dashed edge) and no rank — its two counts are
  shown, and the trend panel gives the difference as a count. Registrations: 520 of the 928 districts (6,245 of the 86,917
  registrations placed in a district in the latest 12 months, 7.19 %) and no province (the smallest base is 61, Mae Hong
  Son); dissolutions: one province (Mae Hong Son, 19 → 35).
- **Gates** (build, the run stops otherwise): the 77 provinces are those of `data/index.json`; the provinces add up to
  the national series except in the known months, kept as both sources give them — registrations Feb 2021 (the provinces
  20 more), Oct 2023, Nov 2023 and Sep 2024 (1 fewer), dissolutions Dec 2022 (1,115 more, §11); a blank month is a month
  `data/events` names as not fully counted; every province of `data/events` equals `data/series.json` from Jan 2022 (0
  differences); 928 districts are read, each part over the same months in every district, 12 pairs of months.
- **Result** (Observed fact, the files of this release): the country 86,952 registrations against 84,441 (+3.0 %, up;
  above the same month a year earlier in 7 of 12 months) and 25,212 dissolutions against 22,736 (+10.9 %); provinces by
  registrations: 55 up, 9 flat, 13 down; by dissolutions: 46 up, 7 flat, 23 down, 1 small base; districts by
  registrations: 231 up, 30 flat, 147 down, 520 small base.
- **Checks**: the hub's `scripts/check-trend.mjs data/trend/companies.json` — OK, 78 areas, 12,948 points (2026-12-24);
  `tests/trend-view.test.js` (the rebuild, the contract, the district recount, the figures above, the small-base rule).
- **Another copy of the source** (Observed fact, compared 2026-12-24): Administrative Area's trend file of the same DBD
  series differs from this repository's in April 2023 (the registrations of 46 of the 77 provinces) and in Bangkok's
  dissolutions of Dec 2022 (1,015 there, 2,130 here). It is reported to the time-series work; this page reads only its
  own files.
- **Not in the files**: no forecast and no cause — an increase or a decrease is what was counted; a subdistrict has
  years only (§11), so no direction is read below a district.

## Names, links and people round a point (release 0.6.10)

- **A name typed.** The list under the search box is made in the browser from the data of this page (`js/find.js`) and from the names of provinces, districts and subdistricts of CityMETER · Administrative Area (`data/market/names.json`). A name written another way, on the other keyboard layout or with a word one or two keys off is still found; a guess stands apart under its own heading. A press opens the view the name means, and nothing in the data changes.
- **People round a point.** About how many people live within a distance of a point comes from CityMETER · Resident: the registered people of November 2026, shared over the buildings that should be homes, in squares of about 180 m. It is an estimate, rounded to two figures. It says nothing about who passes by, who buys, or tenants and workers registered elsewhere.
- **Kept places.** A place kept with «เก็บ» stays in the reader's own browser; which place it is, is never sent.

## Counting the use of the page (release 0.6.11)

When the page is left, one line of numbers goes to citymeter.pages.dev itself: which page, its language, a small or a wide screen, opened from another page of the site, by a link or by itself, first time, again or often, the seconds it was on screen, and how many times something was opened, found by typing, shared, kept, compared or followed (`js/shell/tally.js` holds the whole list). There is no name of a place in it, no words typed, no address, no code for a reader or a device, and no cookie; nothing ties one line to another. The lines are kept for up to three months, and totals after that. A line under the answer says so and turns it off for that browser; a browser that asks not to be tracked is not counted, and neither is a copy of the page on another site.

## Clusters (release 0.6.12)

- **What a cluster is.** Subdistricts that touch, where one line of business is at least 1.35 times as thick among the companies registered since January 2022 as in the country (three standard errors or more): 469 clusters hold 91,048 of 406,265 new companies. From `data/market/clusters/company.json` of CityMETER · Administrative Area (its DATA_METHOD, section 30). The outline is that of the subdistricts themselves; the name is a draft, after the district that holds most of it.
- **What it does not say.** Standing near is an observation: nobody here is known to buy from anybody, and an address on a register is not always where the work is done. A cluster is no administrative or promotion area.
