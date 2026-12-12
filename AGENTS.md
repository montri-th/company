# CityMETER Company — owner preferences

Set 2026-12-12 (release 0.1.0) on the owner request, VERBATIM except the ChatGPT session link, which is not published:
“ช่วยกำกับ chatsession นี้ [ChatGPT session] เพื่อทำข้อมูลใน dataset google sheet ให้มีความพร้อม มีคุณภาพเพียงพอในการขึ้น demo web CityMETER 3d ครอบคลุมรายนิติบุคคลทั่วประเทศ ทั้ง headquater และสาขา และ timeseries รวมทั้ง Yolk MCP สามารถนำไปใช้ให้บริการได้ แล้วพี่ publish demo web ให้สำเร็จ ใน https://citymeter.pages.dev/” and “พี่สามารถใช้งาน ChatGPT ทำงานแทนเพื่อประหยัด usage ของ claude ได้ตามความเหมาะสม”.

The family rules of CityMETER · Commercial District, Tourist Destination and Administrative Area apply (their `AGENTS.md`
hold the history of each rule). This file keeps the rules that bind this repository.

## Product

- One question: “นิติบุคคลที่จด VAT มีสำนักงานใหญ่และสาขาอยู่ที่ไหน และเกิดใหม่หรือเลิกไปมากแค่ไหน” (drafted from the request; the owner took it to try, 2026-12-12 23:11, VERBATIM: “ลองดู”).
- Measures (owner 2026-12-12 23:43, VERBATIM: “สำนักงานใหญ่น่าจะดูทุนจดทะเบียนรวมในแต่ละพื้นที่เป็นหลักด้วยมั้ย ส่วนสาขาก็ดูจำนวนสาขา … ลองปรับดูนะครับ”): tried with company-r2 (2026-12-13): DBD open data gives a registered capital for 218,834 of the 761,276 juristic persons (28.75 %), and the founding records it comes from give the capital at founding of registrations of 2015–2016 and 2022–2026 only, so an area's sum would mostly show where companies were founded in those years, not the capital of its head offices. 0.3.0 therefore shows no capital; the owner chooses the next step (`DATA_METHOD.md` §9). When capital is shown: registered capital, never paid-up capital, revenue or value; an entity without a figure is unknown, never 0; a dissolution record or a QA flag (tab 44_CAPITAL_QA) keeps it out of the sum; every map of it says how many head offices it covers.
- Levels: the country (77 provinces) → a province (its ตำบล/แขวง on the map) → a district (อำเภอ/เขต) → a subdistrict, and a juristic person (`n=company:<13 digits>`). Address: the citymeter-shell grammar (`at=ABBR`, `ABBR/D/<4>`, `ABBR/S/<6>`).
- The unit is a VAT establishment of the release company-r1 (`DATA_METHOD.md` §1). Every count says “เฉพาะนิติบุคคลที่จด VAT”; never call it every company. DBD's active count is a benchmark across sources and dates, never a match rate.
- Unassigned rows stay at the level they name (a district-only row counts in its district and province); no khwaeng is guessed. Owner 2026-12-12 23:11, VERBATIM: “คงไว้ระดับเขตก่อน ต่อไปลงแขวง ต่อไปอีกลงอาคาร 3d, venue ให้ได้เลย” — district now; khwaeng only by evidence (company-r2 tab 39_SUBDISTRICT_RESOLUTION placed 153 of 4,546, held out of the page until the area tables of company-r2 move together with Yolk's 31_YOLK_AREA_GROUPS, so the page and Yolk never count an area differently); then buildings and venues.
- Buildings (0.2.0, owner 2026-12-12 23:11, VERBATIM: “ทำเลย ช่วย map กับ อาคารสำนักงาน, venue, shopping center, hospital หรือ อื่นๆด้วย”): `data/buildings.json` is written only by `scripts/build/buildings.py` from 37_BUILDING_LINKS (`DATA_METHOD.md` §8). Join a link to its venue by id, never by name; take a venue's point and names from its own demo at a pinned commit; a shape is CityMETER Building V4 by the written rule or no shape at all (a pin) — never a neighbour's piece by guess (the owner's standing complaint about neighbouring buildings). A building's figure reads “at least”: establishments registered at its address, not every company in it. The CM credit rides on the buildings' source. Since 0.3.0 the buildings and places of company-r2 tab 40_BUILDING_LINKS_R2 join them (hospitals, hotels, industrial estates, factories, universities, schools, a government office): `scripts/build/venues.py` resolves every venue in its own demo by id (the demo, the `e=` item and key are in the file), and a site — an industrial estate, a factory, a campus, a school — is always a pin, never one building's shape.
- Juristic persons keep their registered Thai names on the English page (`lang="th" translate="no"`).

## Data

- Built from exports of the research sheet “CityMETER Company Thailand — DBD, VAT & Venue Research Master 2026-12-12” (16 shards and the master), release company-r1, frozen on 12 Dec 2026 (ChatGPT was told not to change the shards and tabs 30–37; a change is company-r2 with a change log). `scripts/build/README.md`.
- Build gate: the recount equals 30_AREA_SUMMARY for every area (0 differences). A rebuild that breaks it is not released.
- Sheet work is ChatGPT's on Claude's instruction (owner 2026-11-29). Never commit the sheet, its exports, private Drive or Sheet links, or credentials.

## Design (LDS 0.9.7 and the owner's standing rules)

- LDS 0.9.7 `standalone-0.9.7-r1`; `count` family copied exactly in `js/scales.js`; colour scales always use the full 41 samples; the same HEX on both themes; 3D columns keep the colour (opacity 1).
- Secondary items never cover content; bilingual TH/EN; ไร่ / ตร.กม., never hectares; no decorative bracket or coloured left rail.
- One provenance line per panel view: dataset · source · date · boundary + “วิธีนับ”.
- `<meta name="robots" content="noindex, nofollow">`; the panel eyebrow `CITYMETER · LOCATION` follows the registry row (dataset_group Location).

## Shared shell

- `js/shell/` is citymeter-shell (`js/shell/manifest.json`), the same bytes in every CityMETER demo; change it in every repository at once.
- Since release 0.1.2 (citymeter-shell 0.7.0, 2026-12-12; time-series plan TS-02, TS-03 and TS-05 in the hub's docs/time-series, on the owner's approval of the plan) the shell carries time: `t` in the address (`yyyy` or `yyyy-mm`, Christian era, after `m`; an invalid value is dropped) and the trend panel `js/shell/trend.js` with `trend.css`. This page shows no trend panel yet: nothing loads `js/shell/trend.js` or `trend.css` until the demo has a trend file of its own. 0.7.0 adds `js/shell/trend.js` and `trend.css` and changes `js/shell/url.js`, its manifest and `tests/shell.test.js`; nothing else changes here.

## Release and publication

- One cache tag `?v=YYYYMMDD-rN` on every entry and module (`tests/release.test.js`), with `package.json`, `design-intent.json` and `handoff/product-brief.json`.
- Local renders are not proof of a live release: `npm run verify:live` and a live walk (Thai and English, desktop and 393 px) before calling a release done.
- Release 0.1.1 (2026-12-12, cache tag `20261212-r2`): the live walk of 0.1.0 at 393 px found the dock over the first line of the map's credit (Administrative Area, whose code this demo took, has the same gap). `trackAttribution` in `js/app.js` (Commercial District's) gives `.map-panel` the credit's live height (`--attrib-height`) and `.is-attrib-compact` once it folds to its (i) button: the dock stands above the open credit and drops beside the folded one; wider than a phone, where the map is too narrow for the legend and the open credit side by side (a tablet held upright, 761–880 px: at 800 px the legend stood over the credit wrapped to four lines), `.is-legend-lifted` stands the legend and the status line above it. Never fold the credit on load to make room: it is the map data's credit (family rule, owner 2026-11-12). `tests/layout.test.js` guards it.
- Release 0.2.0 (2026-12-13, cache tag `20261213-r1`, on 0.1.2's shell 0.7.0): 3D buildings from 37_BUILDING_LINKS (`data/buildings.json`, `DATA_METHOD.md` §8). `e=building:<venue id>` opens a building (the codec's `items` {building: 'building'}; a Shopping Center `SC-`/`VN-` id or an Office `OFF-` id, the same building whichever venue id is given); the panel links each venue to its own demo. The area columns of 3D step aside from zoom 13.5 (`BUILDING_CLOSE`) so they never bury a building. Juristic persons and buildings without an English name are kept Thai on an English page (`keepDataNames` in `js/lang.js`) so the title and the announcement count as translated.
- Release 0.3.0 (2026-12-13, cache tag `20261213-r2`): 341 buildings and places (240 shapes, 101 pins) from 37_BUILDING_LINKS and 40_BUILDING_LINKS_R2, 11,803 of 11,836 links; 22 venues (33 links) have no point in their demo and are listed in `meta.links.unresolved`. `e=building:` takes any family venue id (checked against the data, never trusted as markup). Registered capital and the khwaeng of tab 39 are held (above).
