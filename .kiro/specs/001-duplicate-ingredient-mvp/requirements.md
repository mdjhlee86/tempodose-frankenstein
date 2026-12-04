# Requirements — 001: Duplicate Ingredient MVP

**Project:** TempoDose Lab  
**Category:** Kiroween 2026 — Frankenstein  
**Status:** Draft  
**Last updated:** 2026-12-04

---

## Scope

This spec covers the minimum viable feature set: synthetic-catalog product selection, QR scan input, in-browser rule engine (duplicate ingredients, contraindicated pairs, dosing spacing), warning cards, checklist export, and mandatory synthetic-data disclaimers. All data is a synthetic demo catalog; no real patient data is collected or transmitted.

---

## Requirements

### REQ-001 — Catalog Display and Selection

**WHEN** the application loads, **THEN** the system SHALL display a searchable list of all products in the synthetic catalog, grouped by category (e.g., Vitamins & Minerals, Herbal Supplements, OTC Analgesics, Demo Rx Analogs), with each product showing its display name and a summary of its active demo ingredients.

**WHEN** a user selects a product from the catalog, **THEN** the system SHALL add it to the active selection list and immediately re-run the rule engine against the updated selection.

**WHEN** a user removes a product from the active selection, **THEN** the system SHALL remove it and re-run the rule engine, clearing any warnings that no longer apply.

**WHERE** fewer than two products are selected, **THEN** the system SHALL display a neutral prompt ("Select at least two products to check for interactions") and show no warning cards.

#### Acceptance Criteria
- AC-001-1: Catalog renders ≥ 25 synthetic products on first load with no network calls beyond the initial page load assets.
- AC-001-2: Selecting product A then product B produces a non-empty selection list showing both products.
- AC-001-3: Removing a product from the selection immediately updates warning cards without page reload.
- AC-001-4: Search/filter input narrows the visible catalog list in real time (< 100 ms debounce).

---

### REQ-002 — QR Scan Input

**WHEN** the user activates the QR scan button, **THEN** the system SHALL request camera access via `getUserMedia` and begin decoding frames using `BarcodeDetector` if available, falling back to the jsQR library otherwise.

**WHEN** a QR code is successfully decoded and its payload matches a known synthetic catalog product ID, **THEN** the system SHALL add that product to the active selection as if the user had selected it manually.

**WHEN** a QR code is decoded but the payload does not match any catalog product, **THEN** the system SHALL display a non-blocking inline message: "QR code not recognized — please select a product manually."

**IF** `getUserMedia` is unavailable or the user denies camera permission, **THEN** the system SHALL immediately display the manual selection fallback UI without an error modal, logging a console warning.

**WHILE** the camera stream is active, **THEN** the system SHALL show a live viewfinder overlay and a "Stop scan" button that closes the stream and releases the camera.

#### Acceptance Criteria
- AC-002-1: Scanning a QR code encoding a valid catalog product ID (e.g., `TDEMO-0042`) adds that product to the selection.
- AC-002-2: When `BarcodeDetector` is unavailable (mocked out), jsQR processes the same frame and returns the same result.
- AC-002-3: Revoking camera permission mid-session shows the fallback UI within one frame cycle.
- AC-002-4: Stopping the scan releases the `MediaStream` track (verified via `track.readyState === 'ended'`).

---

### REQ-003 — Duplicate Ingredient Detection

**WHEN** the rule engine is invoked with two or more selected products, **THEN** the system SHALL query the in-browser SQLite database to find all ingredients that appear in more than one selected product, using a `GROUP BY ingredient_id HAVING COUNT(DISTINCT product_id) > 1` pattern.

**WHEN** one or more duplicate ingredients are found, **THEN** the system SHALL produce a `DUPLICATE` finding for each duplicated ingredient, listing the ingredient's demo display name, its demo daily unit (e.g., "mg", "IU"), and the names of all products containing it.

**IF** the total demo dose across selected products for a duplicated ingredient exceeds the synthetic threshold defined for that ingredient, **THEN** the finding severity SHALL be `HIGH`; otherwise it SHALL be `MODERATE`.

#### Acceptance Criteria
- AC-003-1: Selecting two products that share ingredient `ING-VitC` produces exactly one `DUPLICATE` finding for Vitamin C (Demo).
- AC-003-2: The finding lists both product names and the per-product demo dose.
- AC-003-3: Severity is `HIGH` when summed demo dose exceeds the ingredient's `synthetic_threshold` column value.
- AC-003-4: Unit test `duplicate-detection.test.js` covers this rule with an in-memory sql.js database seeded with known fixture data, achieving 100% branch coverage of the detection function.

---

### REQ-004 — Contraindicated Pair Detection

**WHEN** the rule engine is invoked, **THEN** the system SHALL check every ordered pair of selected products against the `contraindicated_pairs` table, using a symmetric lookup (`(product_a, product_b) OR (product_b, product_a)`).

**WHEN** a contraindicated pair is found, **THEN** the system SHALL produce a `CONTRAINDICATED` finding at severity `HIGH`, including the demo reason text stored in the table and a note that this is synthetic demo data.

**IF** no contraindicated pairs are found, **THEN** no `CONTRAINDICATED` findings SHALL be emitted and the warnings section SHALL omit the contraindication category entirely.

#### Acceptance Criteria
- AC-004-1: Selecting the two products seeded as a contraindicated pair produces exactly one `CONTRAINDICATED` finding.
- AC-004-2: The symmetric lookup is verified by a unit test that inserts `(A, B)` and queries with `(B, A)`.
- AC-004-3: Selecting three products where only one pair is contraindicated produces exactly one `CONTRAINDICATED` finding.

---

### REQ-005 — Dosing Spacing Suggestions

**WHEN** the rule engine is invoked, **THEN** the system SHALL check the `timing_rules` table for any rules that apply to ingredients in the selected products, covering: meal-relative timing (before/after meals), minimum interval hours between products sharing a conflicting ingredient class, and absorption interference flags.

**WHEN** a timing rule applies to any selected product's ingredient, **THEN** the system SHALL produce a `TIMING` finding at severity `LOW` or `MODERATE` (per the `severity` column), including a human-readable demo suggestion (e.g., "Take Demo-IronX at least 2 hours apart from Demo-CalciumY — absorption conflict (synthetic demo)").

**WHERE** multiple timing rules apply to the same ingredient, **THEN** the system SHALL deduplicate by ingredient and emit only the most restrictive rule (longest interval or most specific meal constraint).

#### Acceptance Criteria
- AC-005-1: Selecting a product containing `ING-IronSynth` and another containing `ING-CalciumSynth` produces a `TIMING` finding referencing the synthetic 2-hour separation rule.
- AC-005-2: When three products share the same timing constraint, the engine emits one finding, not three.
- AC-005-3: Unit test `timing-rules.test.js` verifies deduplication with fixture data.

---

### REQ-006 — Warning Cards UI

**WHEN** the rule engine produces findings, **THEN** the system SHALL render one warning card per finding, grouped into sections by severity: `HIGH` findings first, then `MODERATE`, then `LOW`.

**WHEN** there are no findings of a given severity, **THEN** the section header for that severity SHALL be omitted from the DOM.

**WHEN** all selected products produce no findings, **THEN** the system SHALL display a single green-bordered "No interactions detected (synthetic demo data)" card.

**WHILE** the rule engine is computing (async sql.js query), **THEN** the system SHALL show a loading indicator on the results panel.

#### Acceptance Criteria
- AC-006-1: DOM order of warning cards matches severity order (HIGH before MODERATE before LOW).
- AC-006-2: Zero-finding state renders the green confirmation card.
- AC-006-3: Each card includes the finding type badge, affected product names, and the disclaimer phrase "synthetic demo data".

---

### REQ-007 — Checklist Export (Print / PDF)

**WHEN** the user clicks "Export Checklist", **THEN** the system SHALL render a print-optimized view containing: the date/time of the check, the list of selected products (name + demo ingredient summary), all findings grouped by severity, and the disclaimer block, then trigger `window.print()`.

**WHERE** a print stylesheet is applied, **THEN** the navigation bar, QR scanner panel, and catalog selection panel SHALL be hidden, and the checklist SHALL be paginated with page breaks before each severity group.

**IF** the browser does not support `window.print()`, **THEN** the system SHALL display the checklist in a full-screen modal that the user can manually print or screenshot.

#### Acceptance Criteria
- AC-007-1: `@media print` stylesheet hides `#nav`, `#scanner-panel`, `#catalog-panel`.
- AC-007-2: The printed checklist includes the phrase "This output is based on synthetic demo data and is NOT medical advice."
- AC-007-3: Each finding card prints on a single page (no mid-card page breaks via `break-inside: avoid`).

---

### REQ-008 — Synthetic-Data Disclaimer on Every Screen

**WHERE** any screen or view in the application is visible to the user, **THEN** the system SHALL display a persistent disclaimer banner reading: "⚠ TempoDose Lab uses a synthetic demo catalog. This is not medical advice and contains no real patient data."

**WHEN** the application initializes, **THEN** the disclaimer SHALL be rendered before any catalog data or results are shown.

**IF** the disclaimer banner is removed from the DOM (e.g., via browser dev tools), **THEN** the application SHALL NOT behave differently — the disclaimer is a UI element, not a gate.

#### Acceptance Criteria
- AC-008-1: The disclaimer element with `id="disclaimer-banner"` is present in the initial HTML (`index.html`) as a static element, not injected by JavaScript.
- AC-008-2: The disclaimer text is included verbatim in the printed checklist output.
- AC-008-3: No screen transition or state change removes or hides the banner.

---

### REQ-009 — Offline Operation After First Load

**WHEN** the application has been loaded at least once and the user subsequently opens it without a network connection, **THEN** the system SHALL function fully: catalog browsing, product selection, rule engine, and checklist export SHALL all work without any network request.

**IF** CDN-hosted sql.js is unreachable on first load, **THEN** the application SHALL display a fallback message explaining that the demo catalog requires sql.js and provide a link to the GitHub repo for local setup instructions.

#### Acceptance Criteria
- AC-009-1: A Service Worker (or equivalent Cache API strategy) caches all page assets, sql.js WASM, and the seed SQL file on first load.
- AC-009-2: With the network tab set to "Offline" after first load, all core features work without console errors referencing failed fetches.
- AC-009-3: The CDN-failure fallback message is tested by a unit/integration test that mocks `fetch` to reject.

---

### REQ-010 — Unit Test Coverage of the Rule Engine

**WHEN** `node --test tests/` is executed in the project root, **THEN** all rule engine unit tests SHALL pass with exit code 0 and SHALL cover: duplicate detection (REQ-003), contraindication lookup (REQ-004), timing deduplication (REQ-005), and severity assignment logic.

**IF** any rule engine test fails, **THEN** the exit code SHALL be non-zero, enabling CI gate enforcement.

**WHERE** tests run, **THEN** they SHALL use an in-memory sql.js instance (no file I/O) seeded from fixture objects, SHALL import engine functions as ES modules or CommonJS modules consistently, and SHALL complete in under 10 seconds on commodity hardware.

#### Acceptance Criteria
- AC-010-1: `node --test tests/` exits 0 when all tests pass.
- AC-010-2: Test output names each test case by REQ ID (e.g., `REQ-003 duplicate: shared VitC HIGH severity`).
- AC-010-3: Test files are located under `tests/` and do not require a browser environment (pure Node.js).
- AC-010-4: Combined branch coverage of `src/engine.js` is ≥ 90% as measured by Node.js built-in `--experimental-test-coverage` or c8.
