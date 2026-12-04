// TempoDose Lab — UI logic (REQ-001 catalog, REQ-002 QR, REQ-006 cards,
// REQ-007 checklist export, REQ-009 offline). Synthetic demo data only —
// selections never leave the browser; no network calls carry user data.

import {
  createDatabase,
  listProducts,
  findProductByPayload,
  runEngine,
  buildTimeline,
  catalogStats,
} from "./engine.js";
import { SEED_SQL, DEMO_SCENARIO_IDS, PRINT_DISCLAIMER } from "./data.js";

const state = { db: null, products: [], selectedIds: [], findings: [], scanActive: false, stream: null, scanTimer: null, detector: null };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function init() {
  try {
    const SQL = await window.initSqlJs({ locateFile: (f) => `./vendor/${f}` });
    state.db = createDatabase(SQL, SEED_SQL);
  } catch (err) {
    console.warn("sql.js failed to load", err);
    $("results-panel").innerHTML =
      '<div class="card card-error"><h3>Demo engine unavailable</h3><p>sql.js could not be loaded. ' +
      'See the project README for local setup instructions. (Synthetic demo data only — not medical advice.)</p></div>';
    return;
  }
  state.products = listProducts(state.db);
  renderStats();
  renderCatalog("");
  renderDemoQrs();
  renderAll();
  wireEvents();
  if (new URLSearchParams(location.search).get("demo") === "1") loadDemoScenario();
}

function renderStats() {
  const s = catalogStats(state.db);
  $("catalog-stats").textContent =
    `${s.products} synthetic products · ${s.ingredients} synthetic ingredients · ` +
    `${s.contraindicatedPairs} contraindicated demo pairs · ${s.timingRules} spacing rules`;
}

function renderCatalog(filter) {
  const q = filter.trim().toLowerCase();
  const groups = new Map();
  for (const p of state.products) {
    if (q && !`${p.name} ${p.ingredient_summary} ${p.id}`.toLowerCase().includes(q)) continue;
    if (!groups.has(p.category)) groups.set(p.category, []);
    groups.get(p.category).push(p);
  }
  $("catalog-list").innerHTML =
    [...groups.entries()]
      .map(
        ([cat, items]) => `
      <h3 class="catalog-group">${esc(cat)}</h3>
      <div class="catalog-grid">${items
        .map(
          (p) => `
        <label class="product-card${state.selectedIds.includes(p.id) ? " selected" : ""}">
          <input type="checkbox" data-product="${esc(p.id)}" ${state.selectedIds.includes(p.id) ? "checked" : ""}>
          <span class="product-name">${esc(p.name)}</span>
          <span class="product-code">${esc(p.qr_payload)}</span>
          <span class="product-ingredients">${esc(p.ingredient_summary)}</span>
        </label>`
        )
        .join("")}</div>`
      )
      .join("") || '<p class="muted">No synthetic products match that filter.</p>';
  for (const box of document.querySelectorAll("[data-product]")) {
    box.addEventListener("change", () => toggleProduct(box.dataset.product, box.checked));
  }
}

function toggleProduct(id, on) {
  state.selectedIds = on
    ? [...new Set([...state.selectedIds, id])]
    : state.selectedIds.filter((x) => x !== id);
  renderCatalog($("catalog-search").value);
  renderAll();
}

function addToSelection(id) {
  if (!state.selectedIds.includes(id)) state.selectedIds.push(id);
  renderCatalog($("catalog-search").value);
  renderAll();
}

function renderAll() {
  renderSelection();
  renderResults();
  renderTimeline();
  renderChecklist();
}

function renderSelection() {
  const el = $("selection-list");
  if (!state.selectedIds.length) {
    el.innerHTML = '<p class="muted">Nothing selected yet. Tick products above, scan a demo QR code, or load the demo scenario.</p>';
    return;
  }
  el.innerHTML = state.selectedIds
    .map((id) => {
      const p = state.products.find((x) => x.id === id);
      return `<span class="chip">${esc(p ? p.name : id)} <button type="button" data-remove="${esc(id)}" aria-label="Remove ${esc(id)}">×</button></span>`;
    })
    .join("");
  for (const btn of el.querySelectorAll("[data-remove]")) {
    btn.addEventListener("click", () => toggleProduct(btn.dataset.remove, false));
  }
}

function renderResults() {
  const panel = $("results-panel");
  if (state.selectedIds.length < 2) {
    panel.innerHTML = '<p class="muted">Select at least two products to check for interactions (synthetic demo).</p>';
    state.findings = [];
    return;
  }
  panel.innerHTML = '<p class="muted" role="status">Checking synthetic demo rules…</p>';
  state.findings = runEngine(state.db, state.selectedIds);
  if (!state.findings.length) {
    panel.innerHTML =
      '<div class="card card-ok"><span class="badge badge-ok">OK</span><h3>No interactions detected (synthetic demo data)</h3>' +
      "<p>No duplicate ingredients, contraindicated pairs, or spacing conflicts were found in the synthetic demo catalog for this selection.</p></div>";
    return;
  }
  const groups = ["HIGH", "MODERATE", "LOW"]
    .map((sev) => {
      const items = state.findings.filter((f) => f.severity === sev);
      if (!items.length) return "";
      return `<h3 class="severity-heading severity-${sev.toLowerCase()}">${sev} severity (synthetic demo)</h3>` + items.map(findingCard).join("");
    })
    .join("");
  panel.innerHTML = groups;
}

function findingCard(f) {
  const detail =
    f.type === "DUPLICATE"
      ? `<ul>${f.products.map((p) => `<li>${esc(p.name)} — ${esc(p.demoDose)} ${esc(f.unit)} (demo dose)</li>`).join("")}</ul>`
      : f.type === "CONTRAINDICATED"
        ? `<p>${esc(f.nameA)} + ${esc(f.nameB)}</p>`
        : `<p class="muted">Minimum interval: ${esc(f.minIntervalHours)} h${f.mealConstraint ? ` · meal constraint: ${esc(f.mealConstraint.replace("_", " "))}` : ""} (synthetic demo rule)</p>`;
  return `<article class="card warning-card severity-${f.severity.toLowerCase()}">
    <span class="badge badge-${f.severity.toLowerCase()}">${esc(f.type)} · ${esc(f.severity)}</span>
    <p>${esc(f.message)}</p>${detail}
    <p class="muted">Synthetic demo data — consider discussing with your clinician.</p>
  </article>`;
}

function renderTimeline() {
  const el = $("timeline-panel");
  if (state.selectedIds.length < 2) {
    el.innerHTML = '<p class="muted">A suggested morning / midday / evening placement appears here once two or more products are selected (synthetic demo).</p>';
    return;
  }
  const t = buildTimeline(state.db, state.selectedIds, state.findings);
  const slot = (title, items) =>
    `<div class="timeline-slot"><h4>${title}</h4>${items.length ? `<ul>${items.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : '<p class="muted">—</p>'}</div>`;
  el.innerHTML =
    `<div class="timeline-grid">${slot("Morning (demo)", t.morning)}${slot("Midday (demo)", t.midday)}${slot("Evening (demo)", t.evening)}</div>` +
    (t.notes.length ? `<ul class="timeline-notes">${t.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : "");
}

function renderChecklist() {
  const el = $("checklist-panel");
  const now = new Date().toLocaleString();
  const selected = state.selectedIds
    .map((id) => state.products.find((p) => p.id === id))
    .filter(Boolean)
    .map((p) => `<li><label><input type="checkbox"> ${esc(p.name)} (${esc(p.qr_payload)}) — ${esc(p.ingredient_summary)}</label></li>`)
    .join("");
  const findings = state.findings.length
    ? state.findings.map((f) => `<li><label><input type="checkbox"> [${esc(f.severity)}] ${esc(f.message)}</label></li>`).join("")
    : "<li>No findings for the current selection (synthetic demo data).</li>";
  el.innerHTML = `
    <h2>Discuss-with-your-clinician checklist (synthetic demo)</h2>
    <p>Generated: ${esc(now)}</p>
    <h3>Selected synthetic products</h3><ul class="checklist">${selected || "<li>None selected.</li>"}</ul>
    <h3>Findings to discuss</h3><ul class="checklist">${findings}</ul>
    <h3>Questions for your clinician</h3>
    <ul class="checklist">
      <li><label><input type="checkbox"> Are any of my real products duplicating an ingredient?</label></li>
      <li><label><input type="checkbox"> Should any of my real products be spaced apart in time?</label></li>
      <li><label><input type="checkbox"> Is anything I take a poor combination with anything else I take?</label></li>
    </ul>
    <p class="print-disclaimer">${esc(PRINT_DISCLAIMER)}</p>`;
}

function loadDemoScenario() {
  state.selectedIds = [...DEMO_SCENARIO_IDS];
  renderCatalog($("catalog-search").value);
  renderAll();
  $("results-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---- QR (REQ-002): BarcodeDetector first, jsQR fallback, manual fallback ----
async function startScan() {
  const status = $("scan-status");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    console.warn("getUserMedia unavailable — manual fallback shown");
    status.textContent = "Camera unavailable — select manually or type a demo code (e.g. TD-002).";
    return;
  }
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
  } catch (err) {
    console.warn("Camera permission denied — manual fallback shown", err);
    status.textContent = "Camera unavailable — select manually or type a demo code (e.g. TD-002).";
    return;
  }
  state.scanActive = true;
  $("scanner-view").hidden = false;
  $("stop-scan").hidden = false;
  $("start-scan").hidden = true;
  const video = $("scan-video");
  video.srcObject = state.stream;
  await video.play().catch(() => {});
  if ("BarcodeDetector" in window) {
    try { state.detector = new window.BarcodeDetector({ formats: ["qr_code"] }); } catch { state.detector = null; }
  }
  status.textContent = state.detector ? "Scanning with BarcodeDetector…" : "Scanning with jsQR fallback…";
  state.scanTimer = setInterval(processFrame, 250);
}

async function processFrame() {
  if (!state.scanActive) return;
  const video = $("scan-video");
  const canvas = $("scan-canvas");
  if (!video.videoWidth) return;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  let payload = null;
  if (state.detector) {
    try {
      const codes = await state.detector.detect(canvas);
      if (codes.length) payload = codes[0].rawValue;
    } catch { /* fall through to jsQR */ }
  }
  if (!payload && window.jsQR) {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = window.jsQR(img.data, canvas.width, canvas.height);
    if (code) payload = code.data;
  }
  if (payload) onQrPayload(payload);
}

function onQrPayload(payload) {
  const id = findProductByPayload(state.db, String(payload).trim().toUpperCase());
  if (id) {
    addToSelection(id);
    $("scan-status").textContent = `Added ${id} from QR code (synthetic demo).`;
    stopScan();
  } else {
    $("scan-status").textContent = "QR code not recognized — please select a product manually.";
  }
}

function stopScan() {
  state.scanActive = false;
  if (state.scanTimer) clearInterval(state.scanTimer);
  if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
  state.stream = null;
  $("scanner-view").hidden = true;
  $("stop-scan").hidden = true;
  $("start-scan").hidden = false;
}

function renderDemoQrs() {
  const el = $("demo-qr-grid");
  if (!window.qrcode) { el.innerHTML = '<p class="muted">QR generator unavailable.</p>'; return; }
  el.innerHTML = state.products
    .map((p) => {
      const qr = window.qrcode(0, "M");
      qr.addData(p.qr_payload);
      qr.make();
      return `<figure class="qr-card">${qr.createSvgTag({ cellSize: 3, margin: 6, scalable: true })}<figcaption>${esc(p.name)}<br><code>${esc(p.qr_payload)}</code></figcaption></figure>`;
    })
    .join("");
}

function wireEvents() {
  let debounce = null;
  $("catalog-search").addEventListener("input", (e) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => renderCatalog(e.target.value), 80);
  });
  $("load-demo").addEventListener("click", loadDemoScenario);
  $("clear-selection").addEventListener("click", () => {
    state.selectedIds = [];
    renderCatalog($("catalog-search").value);
    renderAll();
  });
  $("start-scan").addEventListener("click", startScan);
  $("stop-scan").addEventListener("click", stopScan);
  $("manual-add").addEventListener("click", () => {
    const code = $("manual-code").value.trim().toUpperCase();
    if (code) onQrPayload(code);
  });
  $("export-checklist").addEventListener("click", () => {
    renderChecklist();
    if (typeof window.print === "function") window.print();
    else $("checklist-panel").scrollIntoView();
  });
}

init();
