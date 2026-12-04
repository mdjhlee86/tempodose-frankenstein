// TempoDose Lab — rule engine (REQ-003 duplicate, REQ-004 contraindicated,
// REQ-005 timing). Pure functions over a sql.js Database handle; identical
// code runs in the browser and under `node --test` (REQ-010).
// Synthetic demo data only — not medical advice.

export function createDatabase(SQL, seedSql) {
  const db = new SQL.Database();
  db.run(seedSql);
  return db;
}

function queryAll(db, sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    if (params.length) stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

function placeholders(ids) {
  return ids.map(() => "?").join(", ");
}

export function listProducts(db) {
  return queryAll(
    db,
    `SELECT p.id, p.name, p.category, p.description, p.qr_payload,
            GROUP_CONCAT(i.display_name || ' ' || CASE WHEN pi.demo_dose = CAST(pi.demo_dose AS INTEGER) THEN CAST(pi.demo_dose AS INTEGER) ELSE pi.demo_dose END || ' ' || i.unit, '; ') AS ingredient_summary
     FROM products p
     LEFT JOIN product_ingredients pi ON pi.product_id = p.id
     LEFT JOIN ingredients i ON i.id = pi.ingredient_id
     GROUP BY p.id
     ORDER BY p.category, p.name`
  );
}

export function findProductByPayload(db, payload) {
  const rows = queryAll(db, "SELECT id FROM products WHERE qr_payload = ? OR id = ?", [payload, payload]);
  return rows.length ? rows[0].id : null;
}

// REQ-003 — duplicate ingredient detection via GROUP BY ... HAVING.
export function findDuplicates(db, selectedIds) {
  if (!selectedIds || selectedIds.length < 2) return [];
  const rows = queryAll(
    db,
    `SELECT i.id AS ingredient_id, i.display_name AS ingredient_name, i.unit,
            i.synthetic_threshold, SUM(pi.demo_dose) AS total_demo_dose,
            COUNT(DISTINCT pi.product_id) AS product_count
     FROM product_ingredients pi
     JOIN ingredients i ON pi.ingredient_id = i.id
     WHERE pi.product_id IN (${placeholders(selectedIds)})
     GROUP BY pi.ingredient_id
     HAVING COUNT(DISTINCT pi.product_id) > 1
     ORDER BY i.display_name`,
    selectedIds
  );
  return rows.map((r) => {
    const perProduct = queryAll(
      db,
      `SELECT p.name AS product_name, pi.demo_dose
       FROM product_ingredients pi JOIN products p ON p.id = pi.product_id
       WHERE pi.ingredient_id = ? AND pi.product_id IN (${placeholders(selectedIds)})
       ORDER BY p.name`,
      [r.ingredient_id, ...selectedIds]
    );
    return {
      type: "DUPLICATE",
      severity: r.total_demo_dose > r.synthetic_threshold ? "HIGH" : "MODERATE",
      ingredientId: r.ingredient_id,
      ingredientName: r.ingredient_name,
      unit: r.unit,
      totalDemoDose: r.total_demo_dose,
      syntheticThreshold: r.synthetic_threshold,
      products: perProduct.map((p) => ({ name: p.product_name, demoDose: p.demo_dose })),
      message:
        `Potential duplicate detected (synthetic demo): ${r.ingredient_name} appears in ` +
        `${perProduct.map((p) => p.product_name).join(", ")} — combined demo dose ` +
        `${r.total_demo_dose} ${r.unit} (synthetic threshold ${r.synthetic_threshold} ${r.unit}).`,
    };
  });
}

// REQ-004 — contraindicated pair detection with symmetric lookup.
export function findContraindicated(db, selectedIds) {
  if (!selectedIds || selectedIds.length < 2) return [];
  const rows = queryAll(
    db,
    `SELECT cp.product_a, cp.product_b, cp.reason,
            p1.name AS name_a, p2.name AS name_b
     FROM contraindicated_pairs cp
     JOIN products p1 ON cp.product_a = p1.id
     JOIN products p2 ON cp.product_b = p2.id
     WHERE cp.product_a IN (${placeholders(selectedIds)})
       AND cp.product_b IN (${placeholders(selectedIds)})
     ORDER BY cp.id`,
    [...selectedIds, ...selectedIds]
  );
  return rows.map((r) => ({
    type: "CONTRAINDICATED",
    severity: "HIGH",
    productA: r.product_a,
    productB: r.product_b,
    nameA: r.name_a,
    nameB: r.name_b,
    reason: r.reason,
    message: `Contraindicated pair flagged (synthetic demo): ${r.name_a} + ${r.name_b}. ${r.reason}`,
  }));
}

// REQ-005 — dosing-spacing suggestions with deduplication:
// one finding per unordered class pair, most restrictive rule wins.
export function findTimingConflicts(db, selectedIds) {
  if (!selectedIds || selectedIds.length < 2) return [];
  const classRows = queryAll(
    db,
    `SELECT DISTINCT i.ingredient_class AS cls, p.id AS product_id, p.name AS product_name
     FROM product_ingredients pi
     JOIN ingredients i ON pi.ingredient_id = i.id
     JOIN products p ON pi.product_id = p.id
     WHERE pi.product_id IN (${placeholders(selectedIds)})
       AND i.ingredient_class IS NOT NULL`,
    selectedIds
  );
  const byClass = new Map();
  for (const r of classRows) {
    if (!byClass.has(r.cls)) byClass.set(r.cls, []);
    byClass.get(r.cls).push({ id: r.product_id, name: r.product_name });
  }
  const rules = queryAll(db, "SELECT * FROM timing_rules ORDER BY id");
  const best = new Map(); // unordered pair key -> finding candidate
  for (const rule of rules) {
    const aProducts = byClass.get(rule.ingredient_a_class) || [];
    const bProducts = byClass.get(rule.ingredient_b_class) || [];
    // Need two different products carrying the two classes.
    const pair = firstDistinctPair(aProducts, bProducts);
    if (!pair) continue;
    const key = [rule.ingredient_a_class, rule.ingredient_b_class].sort().join("|");
    const candidate = {
      type: "TIMING",
      severity: rule.severity,
      classA: rule.ingredient_a_class,
      classB: rule.ingredient_b_class,
      minIntervalHours: rule.min_interval_hours,
      mealConstraint: rule.meal_constraint,
      productA: pair[0],
      productB: pair[1],
      suggestion: rule.suggestion_template.replace("{A}", pair[0].name).replace("{B}", pair[1].name),
    };
    const prev = best.get(key);
    if (!prev || isMoreRestrictive(candidate, prev)) best.set(key, candidate);
  }
  return [...best.values()].map((c) => ({
    ...c,
    message: `Spacing suggestion (synthetic demo): ${c.suggestion}`,
  }));
}

function firstDistinctPair(aProducts, bProducts) {
  for (const a of aProducts) {
    for (const b of bProducts) {
      if (a.id !== b.id) return [a, b];
    }
  }
  return null;
}

function isMoreRestrictive(candidate, prev) {
  if (candidate.minIntervalHours !== prev.minIntervalHours) {
    return candidate.minIntervalHours > prev.minIntervalHours;
  }
  return Boolean(candidate.mealConstraint) && !prev.mealConstraint;
}

const SEVERITY_ORDER = { HIGH: 0, MODERATE: 1, LOW: 2 };

// REQ-003/004/005/006 — combined run, sorted HIGH → MODERATE → LOW.
export function runEngine(db, selectedIds) {
  if (!selectedIds || selectedIds.length < 2) return [];
  const findings = [
    ...findDuplicates(db, selectedIds),
    ...findContraindicated(db, selectedIds),
    ...findTimingConflicts(db, selectedIds),
  ];
  return findings.sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.type.localeCompare(b.type)
  );
}

// Suggested morning / midday / evening placement derived from the timing
// findings (REQ-005 presentation aid). Deterministic, synthetic demo only.
export function buildTimeline(db, selectedIds, findings) {
  if (!selectedIds || selectedIds.length === 0) return { morning: [], midday: [], evening: [], notes: [] };
  const products = queryAll(
    db,
    `SELECT p.id, p.name FROM products p WHERE p.id IN (${placeholders(selectedIds)}) ORDER BY p.name`,
    selectedIds
  );
  const classes = new Map();
  for (const r of queryAll(
    db,
    `SELECT pi.product_id, i.ingredient_class AS cls
     FROM product_ingredients pi JOIN ingredients i ON i.id = pi.ingredient_id
     WHERE pi.product_id IN (${placeholders(selectedIds)})`,
    selectedIds
  )) {
    if (!classes.has(r.product_id)) classes.set(r.product_id, new Set());
    classes.get(r.product_id).add(r.cls);
  }
  const slotOf = (p) => {
    const cls = classes.get(p.id) || new Set();
    if (cls.has("sedative")) return "evening";
    if (cls.has("calcium") || cls.has("magnesium")) return "evening";
    if (cls.has("iron") || cls.has("tetracyclineX") || cls.has("stimulant")) return "morning";
    return "midday";
  };
  const timeline = { morning: [], midday: [], evening: [], notes: [] };
  for (const p of products) timeline[slotOf(p)].push(p.name);
  for (const f of findings.filter((x) => x.type === "TIMING")) {
    timeline.notes.push(f.suggestion);
  }
  for (const f of findings.filter((x) => x.type === "CONTRAINDICATED")) {
    timeline.notes.push(
      `Flagged pair to discuss with your clinician (synthetic demo): ${f.nameA} + ${f.nameB} — no schedule change is suggested by this demo.`
    );
  }
  return timeline;
}

export function catalogStats(db) {
  const one = (sql) => queryAll(db, sql)[0].n;
  return {
    products: one("SELECT COUNT(*) AS n FROM products"),
    ingredients: one("SELECT COUNT(*) AS n FROM ingredients"),
    contraindicatedPairs: one("SELECT COUNT(*) AS n FROM contraindicated_pairs"),
    timingRules: one("SELECT COUNT(*) AS n FROM timing_rules"),
  };
}
