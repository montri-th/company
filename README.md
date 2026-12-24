# CityMETER · Company

Where juristic persons of Thailand are registered and dissolved more or less than a year before, by province and
district (0.6.0), and the VAT-registered juristic persons of Thailand, and since 0.5.2 the other VAT registrants that are not individuals, by
province, district (อำเภอ/เขต) and subdistrict (ตำบล/แขวง): head offices,
branches and all establishments from the Revenue Department's list of VAT registrants (file of 13 Nov 2026), the
Department of Business Development's monthly registrations and dissolutions (Jan 2020–Nov 2026; by district and
subdistrict from Jan 2022), and the juristic persons
with ten or more establishments by province. 2D, or 3D columns in the same LDS colours; buildings and places in 3D.
Thai and English (`?lang=en`).

- Live: https://montri-th.github.io/company/ · https://citymeter.pages.dev/company/
- Product statement: `PRODUCT_STATEMENT.md` · method: `DATA_METHOD.md` · rules for agents: `AGENTS.md` · handoff: `handoff/`
- Data build: `scripts/build/README.md` (the research sheet and its exports are never committed)
- 0.6.0: the page opens on where registrations rise and fall — the map colours provinces and districts by the change of new DBD registrations (the latest 12 months against the 12 before), with registrations and dissolutions in 12 months as counts; the family's trend panel at the country, province and district; a comparison tray under the map; “ถาม Google AI”; the VAT counts of 0.5.x are one press away (`data/trend/`, `scripts/build/trend.mjs`, `DATA_METHOD.md` §16)
- 0.2.0: 3D buildings — 189 shopping centers and office buildings from the sheet's 37_BUILDING_LINKS, each with the VAT establishments registered at its address (`DATA_METHOD.md` §8, `scripts/build/buildings.py`)
- 0.3.0: 341 buildings and places with 40_BUILDING_LINKS_R2 (hospitals, hotels, industrial estates, factories, universities, schools, a government office); registered capital tried and held (`DATA_METHOD.md` §9)
- 0.4.0: places drawn as the Office and Hospital demos draw a venue — the family's 3D buildings, the place in the active-layer colour, research sites as their buildings, industrial estates and campuses as the buildings inside their outline; 342 places
- 0.4.3: OpenStreetMap buildings first (parts and podiums included), CityMETER Building V4 only where OpenStreetMap has none — the Shopping Center demo's rule
- 0.5.6: company-r6 — eight rows of company-r5 counted in the subdistricts their RD address names (subdistricts that had no rows, so r5's name match did not know them); totals of districts, provinces and the country unchanged
- 0.5.5: the column charts (registrations and dissolutions by month and by year, offices by year) read on a vertical axis of round values with hairlines, and each month's or year's values show on a pointer, a tap or the arrow keys (citymeter-shell 0.7.3's axis and tips); a month without a file is named, never read as 0
- 0.5.3: a subdistrict's “at least” line names its reason (khwaeng names from before the split) only in Bang Na and Bang Bon; elsewhere the reason varies, so none is claimed
- 0.5.2: company-r5 — the 3,069 establishments of the 9 Thai public banks that the first name rule left out, and 16,769 VAT registrants outside the four DBD forms that are not natural persons, now count in their areas (`DATA_METHOD.md` §13–14)
- 0.5.1: the same registrations and dissolutions by industry (TSIC section) for any year 2022–2026, with the registered capital of the year (`data/industry/`, `DATA_METHOD.md` §12)
- 0.5.0: DBD registrations and dissolutions of every juristic person by district (monthly) and subdistrict (yearly), and the province series from 2022 rebuilt from the same files — five provinces had read zero (`data/events/`, `DATA_METHOD.md` §11)
- 0.4.9: the Khok Kwang row counted in ต.โคกกว้าง 380803 of อ.บุ่งคล้า on the owner's decision, after Yolk 1.6.67 carried the same areas
- 0.4.8: every VAT establishment listed in its district and subdistrict, a search over all 761,276 juristic persons by name or 13-digit number, and head offices by founding year (`data/lists/`)

```
npm start        # http://127.0.0.1:4173/
npm test         # shell bytes, release identity, layout guards, data gates
```

Shared code: `js/shell/` is citymeter-shell (`js/shell/manifest.json`), the same bytes in every CityMETER demo.
