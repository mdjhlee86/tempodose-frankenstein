# Design — 001: Duplicate Ingredient MVP

**Project:** TempoDose Lab  
**Spec:** 001-duplicate-ingredient-mvp  
**Status:** Draft  
**Last updated:** 2026-12-04

---

## 1. Architecture Overview

TempoDose Lab is a fully static, single-page application (SPA). There is no server, no login, and no backend API. All logic runs in-browser using sql.js (SQLite compiled to WebAssembly). The deployment target is GitHub Pages, served from the repository root.

```
index.html          ← single entry point, served from repo root
├── src/
│   ├── db.js       ← sql.js init, seed loader, query helpers
│   ├── engine.js   ← rule engine: duplicate, contraindicated, timing
│   ├── ui.js       ← DOM rendering: catalog, cards, checklist
│   ├── qr.js       ← QR decode pipeline (BarcodeDetector + jsQR)
│   └── sw.js       ← Service Worker for offline caching
├── data/
│   └── seed.sql    ← synthetic catalog DDL + INSERT statements
├── tests/
│   ├── duplicate-detection.test.js
│   ├── contraindicated-pairs.test.js
│   └── timing-rules.test.js
├── styles/
│   ├── main.css
│   └── print.css
└── .kiro/          ← spec/steering/agent/hook files
```

**Runtime dependency loading order:**
1. `index.html` loads `sql.js` from CDN (with integrity hash); on failure shows offline-setup message.
2. `db.js` fetches `data/seed.sql` (same origin, cached by Service Worker) and executes it in an in-memory SQLite instance.
3. `engine.js` receives a `Database` handle from `db.js` and exposes pure query functions.
4. `ui.js` wires DOM events and calls engine functions; results rendered synchronously after each async query resolves.

---

## 2. sql.js Schema

### 2.1 Table: `products`

```sql
CREATE TABLE products (
    id          TEXT PRIMARY KEY,          -- e.g. 'TDEMO-0001'
    name        TEXT NOT NULL,             -- display name, always includes "(Demo)"
    category    TEXT NOT NULL,             -- 'Vitamins & Minerals' | 'Herbal' | 'OTC Analgesic' | 'Demo Rx Analog'
    description TEXT,
    qr_payload  TEXT UNIQUE               -- value encoded in QR codes for this product
);
```

### 2.2 Table: `ingredients`

```sql
CREATE TABLE ingredients (
    id                  TEXT PRIMARY KEY,  -- e.g. 'ING-VitC'
    display_name        TEXT NOT NULL,     -- e.g. 'Vitamin C (Demo)'
    unit                TEXT NOT NULL,     -- 'mg' | 'IU' | 'mcg' | 'g'
    ingredient_class    TEXT,              -- for timing rule grouping, e.g. 'iron', 'calcium'
    synthetic_threshold REAL NOT NULL      -- sum-dose above this triggers HIGH severity
);
```

### 2.3 Table: `product_ingredients`

```sql
CREATE TABLE product_ingredients (
    product_id    TEXT NOT NULL REFERENCES products(id),
    ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
    demo_dose     REAL NOT NULL,           -- synthetic dose quantity
    PRIMARY KEY (product_id, ingredient_id)
);
```

### 2.4 Table: `contraindicated_pairs`

```sql
CREATE TABLE contraindicated_pairs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    product_a   TEXT NOT NULL REFERENCES products(id),
    product_b   TEXT NOT NULL REFERENCES products(id),
    reason      TEXT NOT NULL,            -- synthetic explanation
    CHECK (product_a < product_b)         -- canonical ordering prevents duplicate rows
);
CREATE INDEX idx_contra_a ON contraindicated_pairs(product_a);
CREATE INDEX idx_contra_b ON contraindicated_pairs(product_b);
```

### 2.5 Table: `timing_rules`

```sql
CREATE TABLE timing_rules (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    ingredient_a_class  TEXT NOT NULL,    -- e.g. 'iron'
    ingredient_b_class  TEXT NOT NULL,    -- e.g. 'calcium'
    min_interval_hours  REAL NOT NULL,    -- minimum separation in hours
    meal_constraint     TEXT,             -- 'before_meals' | 'after_meals' | NULL
    severity            TEXT NOT NULL     -- 'LOW' | 'MODERATE'
        CHECK (severity IN ('LOW','MODERATE')),
    suggestion_template TEXT NOT NULL     -- uses {A} and {B} placeholders
);
```

---

## 3. Synthetic Catalog: Seed Data Design

### 3.1 Coverage Goals

The seed catalog is intentionally synthetic and must NOT use real brand names or real dosing values.

| Category | Product Count | Key Ingredients Covered |
|---|---|---|
| Vitamins & Minerals | 10 | VitC, VitD, VitB12, Iron (Synth), Calcium (Synth), Magnesium (Synth), Zinc (Synth), Folate (Synth) |
| Herbal Supplements | 8 | Ginkgo (Synth), Echinacea (Synth), St.-Johns-Synth, Valerian (Synth), Turmeric (Synth) |
| OTC Analgesic (Demo) | 5 | AcetamX (Synth), IbupX (Synth), AspirinX (Synth), NaproxX (Synth) |
| Demo Rx Analog | 4 | WarfarinX (Synth), LithiumX (Synth), DigoxX (Synth), MethotrexX (Synth) |

**Total:** ≥ 27 products, ≥ 18 unique ingredients, ≥ 6 contraindicated pairs, ≥ 8 timing rules.

### 3.2 Contraindicated Pairs (seed examples)

- `TDEMO-WarfarinX` ↔ `TDEMO-AspirinX`: "Both affect synthetic clotting cascade (demo data)"
- `TDEMO-LithiumX` ↔ `TDEMO-IbupX`: "NSAID analog may raise demo serum levels (synthetic)"
- `TDEMO-StJohnsSynth` ↔ `TDEMO-WarfarinX`: "Demo CYP induction interaction (synthetic)"
- 3 additional pairs covering herbal-herbal and OTC-OTC demo scenarios

### 3.3 Timing Rule Examples (seed)

- `iron` ↔ `calcium`: 2-hour interval, MODERATE
- `iron` ↔ `magnesium`: 2-hour interval, LOW
- `tetracyclineX` ↔ `calcium`: 3-hour interval, MODERATE, `before_meals`
- `digoxX` ↔ `fiber_synth`: 2-hour interval, LOW

### 3.4 QR Payloads

Each product row has a `qr_payload` such as `TDEMO-0001`, matching the product `id`. The `tests/` directory includes a QR fixture set of base64-encoded PNG frames for use in jsQR unit tests.

---

## 4. Rule Engine Algorithms

All engine functions live in `src/engine.js` and accept a `db` (sql.js `Database`) plus a `selectedIds` (`string[]`) parameter.

### 4.1 Duplicate Detection

```sql
-- Called with selectedIds bound as a parameterized list
SELECT
    i.id              AS ingredient_id,
    i.display_name    AS ingredient_name,
    i.unit,
    i.synthetic_threshold,
    SUM(pi.demo_dose) AS total_demo_dose,
    GROUP_CONCAT(p.name, ', ') AS product_names
FROM product_ingredients pi
JOIN ingredients i ON pi.ingredient_id = i.id
JOIN products p    ON pi.product_id    = p.id
WHERE pi.product_id IN (/* selectedIds */)
GROUP BY pi.ingredient_id
HAVING COUNT(DISTINCT pi.product_id) > 1;
```

**Severity assignment:**
- `total_demo_dose > synthetic_threshold` → `HIGH`
- otherwise → `MODERATE`

Returns array of `{ type: 'DUPLICATE', severity, ingredientName, unit, totalDemoDose, productNames }`.

### 4.2 Contraindicated Pair Detection

```sql
SELECT cp.reason, p1.name AS name_a, p2.name AS name_b
FROM contraindicated_pairs cp
JOIN products p1 ON cp.product_a = p1.id
JOIN products p2 ON cp.product_b = p2.id
WHERE (cp.product_a IN (/* selectedIds */) AND cp.product_b IN (/* selectedIds */));
```

The `CHECK (product_a < product_b)` constraint in the schema guarantees canonical ordering. The JS layer sorts each pair lexicographically before lookup to match the constraint.

Returns array of `{ type: 'CONTRAINDICATED', severity: 'HIGH', nameA, nameB, reason }`.

### 4.3 Spacing Conflict Detection

**Step 1:** Resolve ingredient classes for all selected products:

```sql
SELECT DISTINCT i.ingredient_class, p.name AS product_name
FROM product_ingredients pi
JOIN ingredients i ON pi.ingredient_id = i.id
JOIN products p    ON pi.product_id    = p.id
WHERE pi.product_id IN (/* selectedIds */)
  AND i.ingredient_class IS NOT NULL;
```

**Step 2:** Cross-join the class set against `timing_rules`:

```sql
SELECT tr.*, c1.product_name AS product_name_a, c2.product_name AS product_name_b
FROM timing_rules tr
JOIN class_set c1 ON tr.ingredient_a_class = c1.ingredient_class
JOIN class_set c2 ON tr.ingredient_b_class = c2.ingredient_class
WHERE c1.product_name != c2.product_name;
```

(In practice, `class_set` is a JavaScript-constructed temp table or a `WITH` CTE.)

**Step 3 — Deduplication:** Group results by `(ingredient_a_class, ingredient_b_class)` pair, keeping only the row with the largest `min_interval_hours`. Ties broken by `meal_constraint IS NOT NULL` taking priority.

Returns array of `{ type: 'TIMING', severity, suggestion }` where `suggestion` is the `suggestion_template` with `{A}` and `{B}` substituted.

---

## 5. QR Decode Pipeline

```
getUserMedia({ video: { facingMode: 'environment' } })
    │
    ├─ success → draw frames to <canvas> at 200 ms interval
    │               │
    │               ├─ BarcodeDetector.detect(canvas) → payload
    │               └─ (fallback) jsQR(imageData) → payload
    │
    └─ failure → log warning, show manual-selection UI
```

**Frame processing loop (`qr.js`):**

```js
function processFrame(video, canvas, ctx, onResult) {
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  if (window.BarcodeDetector) {
    new BarcodeDetector({ formats: ['qr_code'] })
      .detect(canvas)
      .then(codes => codes[0] && onResult(codes[0].rawValue));
  } else {
    const code = jsQR(imageData.data, canvas.width, canvas.height);
    if (code) onResult(code.data);
  }
}
```

`onResult` validates the payload against the catalog (`SELECT 1 FROM products WHERE id = ?`) and either adds the product to selection or shows the "not recognized" message. The scan loop stops on first successful match or on user "Stop scan" action.

---

## 6. UI Structure

TempoDose Lab is a single HTML page. All sections are always present in the DOM; visibility is controlled via CSS classes.

```
<body>
  <div id="disclaimer-banner">   ← static in HTML, always visible
  <header id="nav">
  <main>
    <section id="catalog-panel">   ← search input + product list
    <section id="scanner-panel">   ← QR viewfinder + stop button
    <section id="selection-panel"> ← selected products chips
    <section id="results-panel">   ← warning cards (HIGH / MODERATE / LOW)
    <section id="checklist-panel"> ← export button + print preview
  </main>
  <footer>                         ← repeat disclaimer, version
</body>
```

**State model (plain JS object, no framework):**

```js
const state = {
  selectedIds: [],       // product IDs currently selected
  findings:    [],       // current engine output
  scanActive:  false,
};
```

Re-render is triggered by calling `render(state)` after any state mutation. `render` does minimal DOM diffing by clearing and repopulating only the `results-panel` and `selection-panel`.

---

## 7. Print / PDF Approach

A separate `styles/print.css` is linked with `media="print"`. It:

- Hides: `#nav`, `#scanner-panel`, `#catalog-panel`, `.export-btn`
- Shows: `#checklist-panel` (normally `display:none` outside print)
- Sets `break-inside: avoid` on each `.warning-card`
- Inserts the disclaimer text as a `::before` pseudo-element on `body` for the print view
- Uses `@page { margin: 1.5cm; }` for clean PDF margins

`window.print()` is called directly. No third-party PDF library is needed; the browser's "Save as PDF" handles PDF generation.

---

## 8. File Layout for GitHub Pages Root Deployment

```
/                       ← repo root
├── index.html          ← GitHub Pages entry point
├── src/
├── data/
├── styles/
├── tests/
├── .kiro/
├── LICENSE
└── README.md
```

No build step, no `docs/` subdirectory. The GitHub Pages source is set to "Deploy from branch: main / (root)". `index.html` uses relative paths for all asset references (`./src/db.js`, `./data/seed.sql`, etc.) so the app works from any sub-path if the Pages URL changes.

---

## 9. Testing Strategy

| File | Scope | Method |
|---|---|---|
| `tests/duplicate-detection.test.js` | REQ-003 | In-memory sql.js, fixture seed, `node:test` |
| `tests/contraindicated-pairs.test.js` | REQ-004 | In-memory sql.js, symmetric lookup verification |
| `tests/timing-rules.test.js` | REQ-005 | Deduplication, meal constraint priority |
| `tests/engine-severity.test.js` | REQ-003, REQ-005 | Boundary values for threshold comparison |
| `tests/qr-pipeline.test.js` | REQ-002 | jsQR with fixture image data, BarcodeDetector mock |

**Runner:** `node --test tests/` (Node.js ≥ 20 built-in test runner). No Jest, no Mocha.

**sql.js in tests:** Each test file does `initSqlJs({ locateFile: f => path.join(__dirname, '../node_modules/sql.js/dist/', f) })` to load the WASM locally. This keeps tests fully offline.

**Coverage:** `node --test --experimental-test-coverage tests/` targeting ≥ 90% branch coverage of `src/engine.js`.
