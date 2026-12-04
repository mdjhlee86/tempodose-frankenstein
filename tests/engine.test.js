// TempoDose Lab rule-engine tests (REQ-010). In-memory sql.js, no file I/O
// beyond the WASM binary in node_modules. Run: node --test tests/
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import path from "node:path";
import initSqlJs from "sql.js";
import {
  createDatabase,
  findDuplicates,
  findContraindicated,
  findTimingConflicts,
  runEngine,
  buildTimeline,
  findProductByPayload,
  catalogStats,
} from "../src/engine.js";
import { SEED_SQL, DEMO_SCENARIO_IDS } from "../src/data.js";

const distDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "node_modules", "sql.js", "dist");
let db;

before(async () => {
  const SQL = await initSqlJs({ locateFile: (f) => path.join(distDir, f) });
  db = createDatabase(SQL, SEED_SQL);
});

// ---- REQ-001 / catalog scale ----
test("REQ-001 catalog scale: >=27 products, >=20 ingredients, >=6 contra pairs, >=8 timing rules", () => {
  const s = catalogStats(db);
  assert.ok(s.products >= 27, `products=${s.products}`);
  assert.ok(s.ingredients >= 20, `ingredients=${s.ingredients}`);
  assert.ok(s.contraindicatedPairs >= 6, `pairs=${s.contraindicatedPairs}`);
  assert.ok(s.timingRules >= 8, `timing=${s.timingRules}`);
});

test("REQ-001 every product has at least one ingredient row", () => {
  const stmt = db.prepare(
    "SELECT COUNT(*) AS n FROM products p WHERE NOT EXISTS (SELECT 1 FROM product_ingredients pi WHERE pi.product_id = p.id)"
  );
  stmt.step();
  assert.equal(stmt.getAsObject().n, 0);
  stmt.free();
});

test("REQ-002 QR payload lookup resolves TD-002 and rejects unknown codes", () => {
  assert.equal(findProductByPayload(db, "TD-002"), "TD-002");
  assert.equal(findProductByPayload(db, "NOPE-999"), null);
});

// ---- REQ-003 duplicates ----
test("REQ-003 duplicate: AcetamX across TD-002+TD-003 is HIGH (1250 > 1200 threshold)", () => {
  const found = findDuplicates(db, ["TD-002", "TD-003"]);
  const acetam = found.find((f) => f.ingredientId === "ING-AcetamX");
  assert.ok(acetam, "AcetamX duplicate expected");
  assert.equal(acetam.severity, "HIGH");
  assert.equal(acetam.totalDemoDose, 1250);
  assert.equal(acetam.products.length, 2);
  assert.deepEqual(acetam.products.map((p) => p.demoDose).sort((a, b) => a - b), [500, 750]);
});

test("REQ-003 duplicate: Vitamin C across TD-010+TD-020 is MODERATE (350 <= 1400)", () => {
  const found = findDuplicates(db, ["TD-010", "TD-020"]);
  assert.equal(found.length, 1);
  assert.equal(found[0].ingredientId, "ING-VitC");
  assert.equal(found[0].severity, "MODERATE");
  assert.equal(found[0].totalDemoDose, 350);
});

test("REQ-003 duplicate: no shared ingredients yields no findings", () => {
  assert.deepEqual(findDuplicates(db, ["TD-004", "TD-018"]), []);
});

test("REQ-003 severity boundary: dose exactly at threshold is MODERATE, threshold+epsilon is HIGH", () => {
  // AcetamX threshold = 1200. TD-001(650)+TD-002(500)=1150 MODERATE;
  // TD-001+TD-003=1400 HIGH. Exact-boundary check via a fixture DB:
  const SQLdb = db;
  SQLdb.run("INSERT INTO products VALUES ('TD-T1','Boundary A (Demo)','Test','fixture','TD-T1'),('TD-T2','Boundary B (Demo)','Test','fixture','TD-T2')");
  SQLdb.run("INSERT INTO product_ingredients VALUES ('TD-T1','ING-VitC',700),('TD-T2','ING-VitC',700)");
  const atThreshold = findDuplicates(SQLdb, ["TD-T1", "TD-T2"]);
  assert.equal(atThreshold.length, 1);
  assert.equal(atThreshold[0].totalDemoDose, 1400);
  assert.equal(atThreshold[0].severity, "MODERATE", "equal to threshold must not be HIGH");
  SQLdb.run("UPDATE product_ingredients SET demo_dose = 700.001 WHERE product_id = 'TD-T2'");
  const above = findDuplicates(SQLdb, ["TD-T1", "TD-T2"]);
  assert.equal(above[0].severity, "HIGH");
  SQLdb.run("DELETE FROM product_ingredients WHERE product_id IN ('TD-T1','TD-T2')");
  SQLdb.run("DELETE FROM products WHERE id IN ('TD-T1','TD-T2')");
});

// ---- REQ-004 contraindicated ----
test("REQ-004 contraindicated: TD-005+TD-021 produces exactly one HIGH finding", () => {
  const found = findContraindicated(db, ["TD-005", "TD-021"]);
  assert.equal(found.length, 1);
  assert.equal(found[0].severity, "HIGH");
  assert.match(found[0].reason, /synthetic demo data/);
});

test("REQ-004 symmetric lookup: selection order (B,A) finds pair stored as (A,B)", () => {
  const forward = findContraindicated(db, ["TD-004", "TD-022"]);
  const reversed = findContraindicated(db, ["TD-022", "TD-004"]);
  assert.equal(forward.length, 1);
  assert.equal(reversed.length, 1);
  assert.equal(reversed[0].productA, "TD-004");
  assert.equal(reversed[0].productB, "TD-022");
});

test("REQ-004 three products with one contraindicated pair produce exactly one finding", () => {
  const found = findContraindicated(db, ["TD-005", "TD-021", "TD-018"]);
  assert.equal(found.length, 1);
});

test("REQ-004 no matching pair yields no contraindicated findings", () => {
  assert.deepEqual(findContraindicated(db, ["TD-007", "TD-018"]), []);
});

// ---- REQ-005 timing ----
test("REQ-005 timing: iron product + calcium product yields 2-hour MODERATE suggestion", () => {
  const found = findTimingConflicts(db, ["TD-010", "TD-011"]);
  const ironCalcium = found.find((f) => f.classA === "iron" && f.classB === "calcium");
  assert.ok(ironCalcium, "iron/calcium timing finding expected");
  assert.equal(ironCalcium.minIntervalHours, 2);
  assert.equal(ironCalcium.severity, "MODERATE");
  assert.match(ironCalcium.suggestion, /IronPlus \(Demo\)/);
  assert.match(ironCalcium.suggestion, /CalciumBone \(Demo\)/);
  assert.match(ironCalcium.suggestion, /synthetic demo/);
});

test("REQ-005 timing dedup: three calcium carriers still emit one iron/calcium finding", () => {
  // TD-010 iron; TD-011, TD-014, TD-015 all carry calcium.
  const found = findTimingConflicts(db, ["TD-010", "TD-011", "TD-014", "TD-015"]);
  const ironCalcium = found.filter(
    (f) => [f.classA, f.classB].sort().join("|") === "calcium|iron"
  );
  assert.equal(ironCalcium.length, 1);
});

test("REQ-005 timing: a single product never conflicts with itself", () => {
  // TD-014 carries both iron and calcium; alone it must not self-flag.
  assert.deepEqual(findTimingConflicts(db, ["TD-014"]), []);
});

test("REQ-005 timing: tetracyclineX rule carries before_meals constraint", () => {
  const found = findTimingConflicts(db, ["TD-027", "TD-011"]);
  const tetra = found.find((f) => f.classA === "tetracyclineX");
  assert.ok(tetra);
  assert.equal(tetra.mealConstraint, "before_meals");
  assert.equal(tetra.minIntervalHours, 3);
});

// ---- runEngine / REQ-006 ordering ----
test("REQ-006 runEngine: fewer than two selections returns []", () => {
  assert.deepEqual(runEngine(db, []), []);
  assert.deepEqual(runEngine(db, ["TD-001"]), []);
});

test("REQ-006 runEngine: findings sorted HIGH before MODERATE before LOW", () => {
  const findings = runEngine(db, DEMO_SCENARIO_IDS);
  const order = { HIGH: 0, MODERATE: 1, LOW: 2 };
  for (let i = 1; i < findings.length; i++) {
    assert.ok(order[findings[i - 1].severity] <= order[findings[i].severity]);
  }
});

test("REQ-006 demo scenario: duplicate + contraindicated + timing all present", () => {
  const findings = runEngine(db, DEMO_SCENARIO_IDS);
  const types = new Set(findings.map((f) => f.type));
  assert.ok(types.has("DUPLICATE"), "duplicate expected");
  assert.ok(types.has("CONTRAINDICATED"), "contraindicated expected");
  assert.ok(types.has("TIMING"), "timing expected");
  const acetam = findings.find((f) => f.type === "DUPLICATE" && f.ingredientId === "ING-AcetamX");
  assert.equal(acetam.severity, "HIGH");
  const contra = findings.find((f) => f.type === "CONTRAINDICATED");
  assert.deepEqual([contra.productA, contra.productB], ["TD-002", "TD-024"]);
  const timing = findings.find((f) => f.type === "TIMING" && f.classA === "iron");
  assert.ok(timing);
});

test("REQ-006 clean selection produces zero findings (green-card state)", () => {
  assert.deepEqual(runEngine(db, ["TD-004", "TD-019"]), []);
});

// ---- timeline ----
test("REQ-005 timeline: iron goes morning, calcium goes evening, notes carry spacing text", () => {
  const findings = runEngine(db, ["TD-010", "TD-011"]);
  const t = buildTimeline(db, ["TD-010", "TD-011"], findings);
  assert.ok(t.morning.includes("IronPlus (Demo)"));
  assert.ok(t.evening.includes("CalciumBone (Demo)"));
  assert.ok(t.notes.some((n) => /2 hours apart/.test(n)));
});

test("REQ-005 timeline: empty selection yields empty slots", () => {
  const t = buildTimeline(db, [], []);
  assert.deepEqual(t, { morning: [], midday: [], evening: [], notes: [] });
});

test("REQ-001 listProducts: returns full catalog with ingredient summaries", async () => {
  const { listProducts } = await import("../src/engine.js");
  const products = listProducts(db);
  assert.equal(products.length, 28);
  const pain = products.find((p) => p.id === "TD-001");
  assert.match(pain.ingredient_summary, /AcetamX \(Synth\) 650 mg/);
  assert.equal(pain.qr_payload, "TD-001");
});

test("REQ-005 timeline: contraindicated pair adds a clinician-discussion note", () => {
  const findings = runEngine(db, ["TD-005", "TD-021"]);
  const t = buildTimeline(db, ["TD-005", "TD-021"], findings);
  assert.ok(t.notes.some((n) => /Flagged pair to discuss/.test(n)));
});

test("REQ-005 timing dedup tiebreak: meal-constrained rule wins at equal interval", () => {
  db.run(
    "INSERT INTO timing_rules (ingredient_a_class, ingredient_b_class, min_interval_hours, meal_constraint, severity, suggestion_template) VALUES ('calcium','iron',2,'after_meals','LOW','Take {A} after meals, 2 hours from {B} (synthetic demo)')"
  );
  const found = findTimingConflicts(db, ["TD-010", "TD-011"]);
  const ironCalcium = found.filter((f) => [f.classA, f.classB].sort().join("|") === "calcium|iron");
  assert.equal(ironCalcium.length, 1);
  assert.equal(ironCalcium[0].mealConstraint, "after_meals");
  db.run("DELETE FROM timing_rules WHERE ingredient_a_class='calcium' AND ingredient_b_class='iron'");
});
