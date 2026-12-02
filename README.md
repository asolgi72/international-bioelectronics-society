# International Bioelectronics Society — concept website

A draft concept site for the planned International Bioelectronics Society (BiotroniS).
Plain static HTML/CSS/JS, no build step. Hosted on Vercel.

| Page | What it shows |
|---|---|
| `index.html` | Landing page: ambition, headline numbers, launch target |
| `network.html` | Interactive world map. Each marker is an institution; clicking it lists the people documented there, with their conference roles and source links |
| `society.html` | Proposed structure: simple e.V. governance (General Assembly + 2–3 person Board, online voting), founding circle, operating model, member value, roadmap, open decisions |

## Data

All map data lives in two JSON files in `data/`.

### `data/institutions.json`

```json
{
  "id": "tu-dresden",
  "name": "TU Dresden",
  "type": "university",
  "city": "Dresden",
  "country": "Germany",
  "lat": 51.028,
  "lng": 13.727,
  "locationPrecision": "campus/city"
}
```

### `data/people.json`

Required: `id`, `name`, `institution` (an institution `id`, or `null` if unknown), `source`.
Optional for people added later: `position`, `department`, `researchFocus`, `website`, `notes`.

```json
{
  "id": "jane-doe",
  "name": "Jane Doe",
  "institution": "tu-dresden",
  "affiliationAsListed": "TU Dresden",
  "position": "Professor of Bioelectronics",
  "researchFocus": "Organic electrochemical transistors",
  "website": "https://...",
  "stats": null,
  "events": [],
  "announced2027": [],
  "source": "Added manually (affiliation looked up 2026-12-01: https://...)"
}
```

Any person whose `source` does not mention the BiotroNiS database gets an "added" badge on the map.

### Adding a person

1. Look up their current affiliation and its location.
2. If the institution is not in `institutions.json`, add it (with coordinates).
3. Add the person to `people.json` with `institution` set to that institution's `id`.
4. Run `python3 tools/validate.py`.
5. Commit and push; Vercel redeploys automatically.

## Provenance

The original 663 people come from `BiotroNiS_Global_Bioelectronics_Network_Database_v2_PRELIMINARY.xlsx`
(AI-assisted compilation of public conference programmes). It is **preliminary**: a programme listing is not proof of attendance,
coverage of conferences is incomplete, and 350+ people have no affiliation in the source. Institution coordinates were assigned
at campus/city level; entries marked "approximate" need checking. `tools/import_xlsx.py` was the one-time import script
(re-running it overwrites manual additions).

## Services & Financial Strategy module

- `strategy.html` + `assets/strategy.js`: internal workspace (decision center, service catalogue, membership, finances, benchmarking, roadmap). Edits are kept in the browser's localStorage; use *Data → Export* to save them as JSON/CSV.
- `services.html` + `assets/services.js`: read-only, presentable view of the proposed offer.
- `data/strategy.json`: default data. To make shared edits permanent, export the JSON and replace this file (keep `"version": 1`, or bump it to reset everyone's local edits).
- All money figures are computed from inputs; projections are illustrative and exclude taxes.
