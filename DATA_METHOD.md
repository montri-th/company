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
| Unassigned | Since the areas of company-r2: 4,393 rows name a district only (4,546 in company-r1, mostly old khwaeng names of Bang Bon and Bang Na that were split; 152 placed by evidence and 1 moved on the owner's decision, below) — counted in the district and province, never guessed into a khwaeng; 2 rows no district; 1 row no province (0105569079237/00000) |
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

## 8. Buildings and places (0.2.0–0.4.0)

Owner 2026-12-12 23:11, VERBATIM: “ทำเลย ช่วย map กับ อาคารสำนักงาน, venue, shopping center, hospital หรือ อื่นๆด้วย”.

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
- **Drawing** (0.4.0; owner 2026-12-13 00:47, VERBATIM: “การแสดงอาคาร 3 มิติในแผนที่ควรดูตัวอย่างของ [Office] หรือ
  [Hospital] … พวก venue บางแห่งบางประเภทที่ผูกหลายอาคารเป็น campus หรือ site ก็ให้แสดงตามนั้นด้วย”): the file carries no
  shape. The page draws the city's buildings as the family does (`js/massing.js`, read while the map draws), OpenStreetMap
  first since 0.4.3 (Shopping Center's D35; owner 2026-12-13 02:17, VERBATIM: “Building 3d ใช้ OSM ก่อน V4 ถ้า LOD สูงกว่า
  เรามี dataset ที่มีวิธีจัดการเรื่องนี้แล้วนะ เราทำแบบที่เคยทำได้มั้ย”): every OSM building, its parts and podium when OSM maps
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
- **Areas of company-r2** (owner 2026-12-13 00:47, VERBATIM: “แขวง 153 แถวจะขยับพร้อม Yolk ในรอบถัดไปเลย”): tab
  39_SUBDISTRICT_RESOLUTION places 152 district-only rows in a khwaeng of the same district (Bang Na 125, Bang Bon 27;
  high confidence, by the RD address, the venue's operator or an official filing; `release_status` candidate_verified_r2).
  One more (0433554000741/00000) points to a subdistrict of another district: its RD address names ต.โคกกว้าง อ.เมืองบึงกาฬ,
  the district before Bung Khla was split from it (minor district 1 April 1991, district 5 December 1996); today ต.โคกกว้าง is
  380803 in 3808. It stayed at 3801 (`held_district_conflict`) until the owner's decision of 2026-12-13 10:56, VERBATIM:
  “ย้ายเลย”; since release 0.4.7 it counts in 380803 (3801: 664 → 663 establishments, its district-only rows 1 → 0; 3808:
  39 → 40; 380803: 10 → 11; Bueng Kan unchanged), with Yolk's groups of the same day. The page counts the areas of 30_AREA_SUMMARY_R2 and Yolk
  the groups of 31_YOLK_AREA_GROUPS_R2, released together so they never count an area differently. Gate: the recount with
  the 152 moves equals 30_AREA_SUMMARY_R2 in all 8,441 areas (0 differences), and 31_YOLK_AREA_GROUPS_R2 adds up to it in
  every area; only six khwaeng change (บางนาเหนือ 2,867 → 2,956 · บางนาใต้ 2,306 → 2,342 · บางบอนเหนือ 1,093 → 1,095 ·
  บางบอนใต้ 666 → 672 · คลองบางพราน 1,293 → 1,302 · คลองบางบอน 1,353 → 1,363), with the district-only rows of Bang Na
  (2,042 → 1,917) and Bang Bon (2,500 → 2,473); provinces, districts and the country are unchanged (tab 46_R2_AREA_DIFF).

## 9. Registered capital (tried with company-r2, not shown)

Owner 2026-12-12 23:43, VERBATIM: “สำนักงานใหญ่น่าจะดูทุนจดทะเบียนรวมในแต่ละพื้นที่เป็นหลักด้วยมั้ย ส่วนสาขาก็ดูจำนวนสาขา … ลองปรับดูนะครับ”.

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
- **Owner's choice** (2026-12-13 00:47, VERBATIM): “เลือก (ก) หาทุนให้ครบทุกรายจากแหล่งที่ใช้ซ้ำได้ก่อน แล้วค่อยใช้เป็นตัววัดหลัก”.
  Next: a pilot of a reusable source on 1,000 juristic persons without a capital and 200 with one (company-r2 tab
  47_CAPITAL_SOURCE_PILOT); a full read only after Claude approves the pilot; the head offices' lead measure on the LDS
  `price` scale once every juristic person has a figure or a stated reason it has none.
- **Full read** (owner 2026-12-13 14:10, VERBATIM: “ทำตามที่พี่แนะนำ”): a script on the owner's computer reads the DBD Open
  API for all 761,276 juristic persons (about one a second, 9–11 days; it pauses and stops by itself when DBD keeps
  answering 429; resumable). Its `results.csv` is not committed.
- **Loader** (prepared 2026-12-13, release 0.4.7; nothing on the page yet): `scripts/build/capital.py` keeps each juristic
  person's last final row (HTTP 200, 400, 403 or 404), sums the registered capital of head offices by the head office's
  province, district and subdistrict, and counts every head office it leaves out by reason: no DBD record, not in DBD's
  registry (403), not operating (the DBD status, kept by name: ร้าง, เลิก, เสร็จการชำระบัญชี, ล้มละลาย, พิทักษ์ทรัพย์เด็ดขาด …;
  operating = ยังดำเนินกิจการอยู่, ฟื้นฟู, คืนสู่ทะเบียน — to confirm with the owner before the measure is shown), a QA flag
  (under 1,000 baht; a partnership above 1,000 million; above ten times the 99.9th percentile of its legal form), or not
  read yet. `complete` is true only when every juristic person asked for has a final row. Paid-up capital is read but
  never summed. Dry run on the 1,200 juristic persons of the pilot (Observed fact): 959 counted, 240 not operating (ร้าง
  187, เสร็จการชำระบัญชี 20, เลิก 17, ล้มละลาย 11, พิทักษ์ทรัพย์เด็ดขาด 5), 1 not in DBD's registry; `--self-test` checks the
  rules on a fixture.
