# TempoDose Lab

A Kiroween 2026 (Frankenstein) hackathon demo: a DUR-style interaction checker
stitched together from in-browser SQLite (**sql.js**), camera QR input
(**BarcodeDetector** with a **jsQR** fallback), and a rule engine that flags
duplicate ingredients, contraindicated pairs, and dosing-spacing conflicts.

> ⚠ TempoDose Lab uses a synthetic demo catalog. This is not medical advice and contains no real patient data.

Every product, ingredient, dose value, and rule in this app is fictional
synthetic demo data. Selections never leave the browser; the app works fully
offline after first load (service worker + locally vendored sql.js/jsQR).

## Run locally

```bash
python3 -m http.server 8765
# open http://localhost:8765/   (add ?demo=1 to auto-load the demo scenario)
```

## Tests

```bash
npm install
node --test tests/*.test.js
```

## Deploy (GitHub Pages)

Push to `main` and set Pages source to branch `main`, folder `/` (root).
All asset paths are relative; there is no build step.

## How it works

- `src/data.js` — synthetic catalog seed SQL (28 products, 26 ingredients,
  7 contraindicated pairs, 10 timing rules).
- `src/engine.js` — rule engine: duplicate detection via
  `GROUP BY ... HAVING COUNT(DISTINCT product_id) > 1`, symmetric
  contraindicated-pair lookup, timing-rule cross-join with deduplication,
  and a morning/midday/evening timeline suggestion. Identical code runs in
  the browser and under `node --test`.
- `src/app.js` — catalog UI, QR scan pipeline, warning cards, printable
  "discuss with your clinician" checklist.
- `sw.js` — cache-first service worker for offline use.
- `vendor/` — sql-wasm.js/.wasm, jsQR, and qrcode-generator, vendored from
  npm so the demo has no CDN dependency.

Spec-driven development artifacts live under `.kiro/` (requirements in EARS
format, design, tasks, steering, agent + hooks).

## License

MIT. Synthetic demo data only — not medical advice.

## Live demo

https://mdjhlee86.github.io/tempodose-frankenstein/ (add `?demo=1` to auto-load the demo scenario)

## Built with Kiro

- **Spec-driven development**: `.kiro/specs/001-duplicate-ingredient-mvp/` — EARS requirements (REQ-001–010), design (sql.js schema, rule algorithms), and 32 traceable tasks, authored in a Kiro CLI session and used as the implementation contract.
- **Steering**: `.kiro/steering/` pins synthetic-data-only, no-medical-advice disclaimers, and offline-first constraints.
- **Hooks**: `.kiro/agents/tempodose.json` runs the unit tests after each file write and verifies LICENSE/.kiro presence before git commands; `.kiro/hooks/run-tests-on-save.kiro.hook` mirrors this for the IDE.
- **Review**: a Kiro CLI review pass checked the implementation requirement-by-requirement (see `REVIEW.md`).
