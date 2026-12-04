# Tasks — 001: Duplicate Ingredient MVP

**Project:** TempoDose Lab  
**Spec:** 001-duplicate-ingredient-mvp  
**Status:** Draft  
**Last updated:** 2026-12-04

Tasks are ordered to build from data model outward to UI, then QR, then export, then deploy. Each task cites the requirement(s) it implements.

---

## Phase 1 — Data Model & Seed

- [x] **T-01** Create `data/seed.sql` with DDL for all five tables (`products`, `ingredients`, `product_ingredients`, `contraindicated_pairs`, `timing_rules`) exactly as specified in design §2.
  - Refs: REQ-003, REQ-004, REQ-005
  - Done when: `sqlite3 :memory: < data/seed.sql` exits 0 with no errors.

- [x] **T-02** Populate `products` with ≥ 27 synthetic products across four categories, each with a unique `qr_payload` value (`TDEMO-NNNN` format).
  - Refs: REQ-001, REQ-002
  - Done when: `SELECT COUNT(*) FROM products` returns ≥ 27.

- [x] **T-03** Populate `ingredients` with ≥ 18 unique synthetic ingredients, all `display_name` values containing "(Demo)", all `synthetic_threshold` values set to realistic-looking but clearly synthetic numbers.
  - Refs: REQ-003
  - Done when: `SELECT COUNT(*) FROM ingredients` returns ≥ 18 and no `display_name` omits "(Demo)".

- [x] **T-04** Populate `product_ingredients` linking each product to 1–4 ingredients with synthetic `demo_dose` values.
  - Refs: REQ-003
  - Done when: every product_id in `products` has at least one row in `product_ingredients`.

- [x] **T-05** Populate `contraindicated_pairs` with ≥ 6 pairs, all using `product_a < product_b` ordering enforced by the CHECK constraint, each with a `reason` text that includes "(synthetic demo data)".
  - Refs: REQ-004
  - Done when: `SELECT COUNT(*) FROM contraindicated_pairs` returns ≥ 6; inserting a reversed pair raises a constraint error.

- [x] **T-06** Populate `timing_rules` with ≥ 8 rows covering iron/calcium, iron/magnesium, and at least four other class pairs; all `suggestion_template` values include "(synthetic demo)".
  - Refs: REQ-005
  - Done when: `SELECT COUNT(*) FROM timing_rules` returns ≥ 8.

---

## Phase 2 — Rule Engine

- [x] **T-07** Create `src/db.js`: exports `initDB()` async function that loads sql.js from CDN (with SHA-384 integrity attribute), fetches `data/seed.sql`, executes it in an in-memory Database, and returns the `Database` handle. On CDN failure, sets a module-level `cdnFailed = true` flag.
  - Refs: REQ-009
  - Done when: `initDB()` resolves to a Database with all five tables populated.

- [x] **T-08** Create `src/engine.js`: exports `findDuplicates(db, selectedIds)` implementing the GROUP BY query from design §4.1. Returns typed finding objects with `severity` assigned per threshold rule.
  - Refs: REQ-003
  - Done when: unit test T-11 passes.

- [x] **T-09** Add `findContraindicated(db, selectedIds)` to `src/engine.js`: implements symmetric pair lookup from design §4.2. Sorts each pair before lookup; returns `HIGH` severity findings.
  - Refs: REQ-004
  - Done when: unit test T-12 passes.

- [x] **T-10** Add `findTimingConflicts(db, selectedIds)` to `src/engine.js`: implements class resolution + timing rule cross-join + deduplication from design §4.3. Returns deduplicated `TIMING` findings with rendered suggestion strings.
  - Refs: REQ-005
  - Done when: unit test T-13 passes.

- [x] **T-10a** Add `runEngine(db, selectedIds)` to `src/engine.js` as a convenience wrapper that calls all three finders and returns a combined findings array sorted by severity (`HIGH` → `MODERATE` → `LOW`).
  - Refs: REQ-003, REQ-004, REQ-005, REQ-006
  - Done when: `runEngine` with 0 or 1 selected IDs returns `[]`.

---

## Phase 3 — Unit Tests

- [x] **T-11** Create `tests/duplicate-detection.test.js`: uses `node:test` + in-memory sql.js fixture. Tests: (a) two products sharing one ingredient → one DUPLICATE finding; (b) sum above threshold → HIGH; (c) sum below threshold → MODERATE; (d) no shared ingredients → empty array.
  - Refs: REQ-003, REQ-010
  - Done when: `node --test tests/duplicate-detection.test.js` exits 0, test names include REQ-003.

- [x] **T-12** Create `tests/contraindicated-pairs.test.js`: tests symmetric lookup (insert A<B, query B<A), one pair found out of three selected products, no pairs when no match.
  - Refs: REQ-004, REQ-010
  - Done when: `node --test tests/contraindicated-pairs.test.js` exits 0, test names include REQ-004.

- [x] **T-13** Create `tests/timing-rules.test.js`: tests deduplication (three products with same class pair → one finding), meal constraint tiebreak, correct suggestion string substitution.
  - Refs: REQ-005, REQ-010
  - Done when: `node --test tests/timing-rules.test.js` exits 0, test names include REQ-005.

- [x] **T-14** Create `tests/engine-severity.test.js`: boundary value tests — dose exactly equal to `synthetic_threshold` (should be MODERATE, not HIGH), dose equal to threshold + 0.001 (should be HIGH).
  - Refs: REQ-003, REQ-010
  - Done when: both boundary assertions pass.

- [x] **T-15** Verify full test suite: `node --test tests/` exits 0, all test names follow `REQ-NNN` naming convention.
  - Refs: REQ-010
  - Done when: CI-equivalent `node --test tests/` run shows zero failures.

---

## Phase 4 — Core UI

- [x] **T-16** Create `index.html` with: `<div id="disclaimer-banner">` as a static element (not JS-injected), all five `<section>` regions from design §6, CDN `<script>` for sql.js with integrity hash, links to `styles/main.css` and `styles/print.css`.
  - Refs: REQ-001, REQ-006, REQ-008
  - Done when: HTML validates with zero errors; disclaimer banner is present before any `<script>` tag.

- [x] **T-17** Create `styles/main.css`: responsive single-column layout, severity color tokens (`--color-high`, `--color-moderate`, `--color-low`), `.warning-card` component, `.chip` for selected products.
  - Refs: REQ-006
  - Done when: page renders without layout overflow on 375 px and 1280 px viewports.

- [x] **T-18** Create `styles/print.css` (`media="print"`): hide `#nav`, `#scanner-panel`, `#catalog-panel`, `.export-btn`; `break-inside: avoid` on `.warning-card`; `@page { margin: 1.5cm }`.
  - Refs: REQ-007
  - Done when: browser print preview shows only disclaimer, selection summary, and findings.

- [x] **T-19** Create `src/ui.js`: implements `renderCatalog(products)`, `renderSelection(selectedIds, products)`, `renderResults(findings)`. Wires search input (debounced 100 ms), product click handlers, remove-chip handlers. Calls `runEngine` and re-renders results panel after each selection change.
  - Refs: REQ-001, REQ-006
  - Done when: selecting/deselecting products updates results panel without page reload.

- [x] **T-20** Implement loading indicator on `#results-panel` while `runEngine` resolves. Show green "No interactions detected" card when findings array is empty.
  - Refs: REQ-006
  - Done when: loading indicator appears/disappears on each engine run; zero-finding card renders with green border.

---

## Phase 5 — QR Scanner

- [x] **T-21** Create `src/qr.js`: exports `startScan(onResult, onError)` and `stopScan()`. Implements `getUserMedia` → `BarcodeDetector` → jsQR fallback pipeline per design §5.
  - Refs: REQ-002
  - Done when: `startScan` calls `onResult` with the QR payload string when a valid code is in frame.

- [x] **T-22** Wire QR scanner to UI in `src/ui.js`: "Scan QR" button shows `#scanner-panel`, renders `<video>` element, starts scan. Valid payload → `addToSelection(id)`. Unknown payload → inline "not recognized" message. "Stop scan" → `stopScan()`, hides panel.
  - Refs: REQ-002
  - Done when: manual test with a QR code encoding `TDEMO-0001` adds the matching product.

- [x] **T-23** Implement `getUserMedia` permission-denied path: catch block sets scanner panel to hidden, shows inline "Camera unavailable — select manually" text, logs `console.warn`.
  - Refs: REQ-002
  - Done when: simulating permission denial (mock `getUserMedia` to reject) shows fallback text without modal or uncaught error.

- [x] **T-24** Add `tests/qr-pipeline.test.js`: mocks `BarcodeDetector` absent, calls jsQR with a fixture `Uint8ClampedArray` (1×1 white pixel), verifies pipeline falls back gracefully (no throw); separate test mocks a valid QR result and verifies `onResult` is called.
  - Refs: REQ-002, REQ-010
  - Done when: `node --test tests/qr-pipeline.test.js` exits 0.

---

## Phase 6 — Checklist Export

- [x] **T-25** Add `renderChecklist()` function to `src/ui.js`: builds the print-view DOM inside `#checklist-panel` with current date/time, selected products, all findings, and the full disclaimer text.
  - Refs: REQ-007, REQ-008
  - Done when: `#checklist-panel` innerHTML includes the string "This output is based on synthetic demo data and is NOT medical advice."

- [x] **T-26** Wire "Export Checklist" button: calls `renderChecklist()` then `window.print()`. Provide graceful fallback if `window.print` is undefined (show checklist in full-screen overlay).
  - Refs: REQ-007
  - Done when: clicking the button in a headless browser test triggers `window.print` (mocked).

---

## Phase 7 — Offline / Service Worker

- [x] **T-27** Create `src/sw.js`: on `install`, cache-first strategy for `index.html`, `src/*.js`, `data/seed.sql`, `styles/*.css`, and the sql.js CDN assets. On `fetch`, serve from cache when network fails.
  - Refs: REQ-009
  - Done when: with DevTools set to Offline after first load, full app functions without network errors.

- [x] **T-28** Register Service Worker in `index.html` (inline script, after all other scripts). Handle registration failure silently (console.warn only).
  - Refs: REQ-009
  - Done when: `navigator.serviceWorker.ready` resolves in first-load test.

- [x] **T-29** Implement CDN-failure fallback in `src/db.js`: when `initDB()` encounters a sql.js load failure, render `#results-panel` with an error card: "sql.js could not be loaded. See README for local setup."
  - Refs: REQ-009
  - Done when: mocking `fetch` to reject for the sql.js URL triggers the error card.

---

## Phase 8 — Deployment

- [x] **T-30** Confirm `index.html` and all assets use relative paths (`./src/`, `./data/`, `./styles/`). No absolute `/` paths that would break GitHub Pages sub-path.
  - Refs: REQ-009
  - Done when: `grep -r 'src="/' index.html src/` returns no matches.

- [x] **T-31** Add `README.md` with: project description, synthetic-data disclaimer, local dev instructions (`python3 -m http.server` or `npx serve`), test instructions (`npm install sql.js && node --test tests/`), and GitHub Pages deploy steps.
  - Done when: README present, contains "synthetic demo" and local server instructions.

- [x] **T-32** Verify end-to-end: open `index.html` from a local static server, select two products sharing an ingredient, confirm a warning card appears, click Export, confirm print preview shows the disclaimer.
  - Refs: REQ-001, REQ-003, REQ-007, REQ-008
  - Done when: manual walkthrough passes all steps without console errors.
