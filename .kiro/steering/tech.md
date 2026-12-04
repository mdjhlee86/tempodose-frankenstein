# Tech Steering — TempoDose Lab

**Applies to:** All implementation tasks  
**Last updated:** 2026-12-04

---

## Stack Constraints

TempoDose Lab is a **static site with zero build step**. These constraints are non-negotiable for the hackathon deployment target (GitHub Pages):

| Constraint | Rationale |
|---|---|
| Plain HTML, CSS, JS only — no transpilation | Deployable from repo root without CI |
| No npm scripts that produce a `dist/` | GitHub Pages deploys from `main` root |
| No frameworks (React, Vue, Svelte) | Reduces load time; demonstrates native browser APIs |
| No CSS preprocessors | Same reason; plain CSS custom properties suffice |
| ES modules via `<script type="module">` | Native in all modern browsers; no bundler needed |

---

## sql.js

- Load sql.js from the **jsDelivr CDN** (`https://cdn.jsdelivr.net/npm/sql.js@1.x/dist/`) with a `crossorigin="anonymous"` and `integrity` (SHA-384) attribute.
- The WASM file (`sql-wasm.wasm`) must also be served locally (copy to `vendor/sql.js/`) as the CDN fallback for offline use after first load. The Service Worker caches both.
- Do NOT use the Node.js-specific build of sql.js in browser code. The browser build is `sql-wasm.js`.
- In tests, load sql.js from `node_modules/sql.js/dist/sql-wasm.js` (installed as a devDependency). This keeps tests fully offline.

```js
// Browser init pattern (src/db.js)
const SQL = await initSqlJs({
  locateFile: file => `https://cdn.jsdelivr.net/npm/sql.js@1.12.0/dist/${file}`
});

// Test init pattern (tests/*.test.js)
import initSqlJs from '../node_modules/sql.js/dist/sql-wasm.js';
const SQL = await initSqlJs({ locateFile: f => `./node_modules/sql.js/dist/${f}` });
```

---

## Offline-First

- A Service Worker (`src/sw.js`) is mandatory. Register it in `index.html`.
- Cache strategy: **cache-first** for all same-origin assets; **stale-while-revalidate** is acceptable for the CDN sql.js assets.
- The app MUST be fully functional after first load with the network tab set to Offline.
- No feature may require a live network connection after the initial asset load.

---

## Testing

- Test runner: **`node --test`** (Node.js built-in, v20+). Do not add Jest, Mocha, or Vitest.
- Test files: `tests/*.test.js`
- Run command: `node --test tests/`
- Coverage command: `node --test --experimental-test-coverage tests/`
- sql.js must be listed as a `devDependency` in `package.json` so tests run offline via `node_modules`.
- Browser-only APIs (`getUserMedia`, `BarcodeDetector`, `window.print`) must be mocked in tests; no headless browser required.

---

## GitHub Pages Deployment

- Entry point: `index.html` at repo root.
- All asset paths are relative (`./src/`, `./data/`, `./styles/`, `./vendor/`).
- No absolute paths (no `/src/...`). This ensures the app works whether served from `https://user.github.io/repo/` or a custom domain.
- GitHub Pages source: branch `main`, folder `/` (root).
- No `docs/` subdirectory, no `gh-pages` branch required.

---

## Browser Compatibility Target

Support the latest two stable versions of Chrome, Firefox, and Safari. Features used (ES modules, `getUserMedia`, `BarcodeDetector`, sql.js WASM) are available in these versions. `BarcodeDetector` is NOT available in Firefox; the jsQR fallback covers this case.

---

## File Naming and Structure

```
index.html
src/db.js
src/engine.js
src/ui.js
src/qr.js
src/sw.js
data/seed.sql
styles/main.css
styles/print.css
vendor/sql.js/sql-wasm.js     ← local fallback, committed
vendor/sql.js/sql-wasm.wasm   ← local fallback, committed
tests/duplicate-detection.test.js
tests/contraindicated-pairs.test.js
tests/timing-rules.test.js
tests/engine-severity.test.js
tests/qr-pipeline.test.js
package.json                  ← devDependencies only: sql.js
```

Do not add files outside this structure without updating this steering document.
