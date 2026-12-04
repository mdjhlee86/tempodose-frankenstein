# Safety Steering — TempoDose Lab

**Applies to:** All agent runs, all code generation, all data authoring  
**Last updated:** 2026-12-04

---

## Principle

TempoDose Lab must never be mistaken for a real clinical tool. Every technical and content decision must be defensible under this principle.

---

## Rule 1 — No Real Drug Dosing Advice

The application MUST NOT contain, reference, or link to:

- Real pharmacopoeia dosing recommendations (e.g., "adults: 500 mg every 4–6 hours")
- Real drug brand names (Tylenol, Advil, Lipitor, Metformin, Warfarin, etc.)
- Real drug interaction databases (DrugBank IDs, RxNorm CUIs, FDA NDC codes)
- Real clinical severity classifications (NCI CTCAE, WHO grades, FDA labeling categories)

If a seed data value looks like it could be a real clinical threshold, it must be changed to a clearly synthetic number before commit.

---

## Rule 2 — Synthetic Ingredient Names and Demo Data Labels

All ingredient and product names in `data/seed.sql` and in any agent-generated code MUST use one of the approved fabrication patterns:

| Pattern | Example |
|---|---|
| Append "(Demo)" | `Vitamin C (Demo)` |
| Append "(Synth)" | `Calcium (Synth)` |
| Use an invented suffix | `AcetamX`, `IbupX`, `IronSynth` |
| Prefix with "Demo-" | `Demo-WarfarinX` |

No name may be plausibly confused with a real drug or supplement without one of these markers.

---

## Rule 3 — No Patient Data Collection

The application MUST NOT:

- Prompt for, store, or display any patient-identifiable information (name, DOB, weight, diagnosis, prescriber)
- Persist selected products beyond the browser session (no `localStorage`, no `IndexedDB`, no cookies)
- Transmit selected products, findings, or any user interaction to any remote server or analytics endpoint

The only network calls permitted are:
- Initial page load asset requests (HTML, CSS, JS, sql.js WASM, seed.sql)
- Service Worker cache population of the above

No user selection, no QR scan result, and no finding may be included in any URL, query parameter, or HTTP request body.

---

## Rule 4 — No Network Calls with User Selections

The rule engine runs entirely in-browser using sql.js. It MUST NOT:

- Call any external API with ingredient names, product IDs, or selections
- Use `fetch`, `XMLHttpRequest`, or `WebSocket` with user-derived data
- Use third-party analytics SDKs (Google Analytics, Mixpanel, Sentry, etc.)

If an observability tool is added in a future iteration, it must be scoped to anonymous page-load timing only and must be disclosed in the README.

---

## Rule 5 — Disclaimer Enforcement

Every screen, card, and exported document must carry the canonical disclaimer (see `steering/product.md`). An agent MUST NOT:

- Remove the `id="disclaimer-banner"` element from `index.html`
- Add CSS that sets `#disclaimer-banner { display: none }` or `visibility: hidden`
- Generate a print stylesheet that hides the disclaimer text
- Create any route, modal, or overlay that renders without the disclaimer visible

---

## Rule 6 — Reviewing Agent-Generated Seed Data

Before committing any agent-generated additions to `data/seed.sql`, the author must verify:

1. No real brand names appear in `name` or `display_name` columns.
2. All `reason` text in `contraindicated_pairs` includes "synthetic demo data".
3. All `suggestion_template` text in `timing_rules` includes "(synthetic demo)".
4. No `demo_dose` or `synthetic_threshold` value matches a known real clinical limit.

This check can be automated: `grep -Ei '(tylenol|advil|warfarin|lithium|digoxin|methotrexate)' data/seed.sql` must return no matches (note: "WarfarinX", "LithiumX" etc. are acceptable as they are clearly synthetic).
