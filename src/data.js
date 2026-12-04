// TempoDose Lab — synthetic demo catalog seed data.
// EVERYTHING in this file is fictional: invented product names, invented
// ingredient names, invented dose values. Synthetic demo data only —
// not medical advice, no real patient data.

export const DISCLAIMER =
  "⚠ TempoDose Lab uses a synthetic demo catalog. This is not medical advice and contains no real patient data.";

export const PRINT_DISCLAIMER =
  "This output is based on synthetic demo data and is NOT medical advice. TempoDose Lab is a hackathon demonstration. Always consult a qualified healthcare professional before changing medications or supplements.";

// One-click demo scenario: duplicate (AcetamX HIGH, Vitamin C MODERATE),
// one contraindicated pair (MaoiX × ColdRelief), timing conflicts
// (iron/calcium, stimulant/decongestant).
export const DEMO_SCENARIO_IDS = ["TD-002", "TD-003", "TD-010", "TD-011", "TD-024"];

export const SEED_SQL = `
CREATE TABLE products (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    category    TEXT NOT NULL,
    description TEXT,
    qr_payload  TEXT UNIQUE
);
CREATE TABLE ingredients (
    id                  TEXT PRIMARY KEY,
    display_name        TEXT NOT NULL,
    unit                TEXT NOT NULL,
    ingredient_class    TEXT,
    synthetic_threshold REAL NOT NULL
);
CREATE TABLE product_ingredients (
    product_id    TEXT NOT NULL REFERENCES products(id),
    ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
    demo_dose     REAL NOT NULL,
    PRIMARY KEY (product_id, ingredient_id)
);
CREATE TABLE contraindicated_pairs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    product_a   TEXT NOT NULL REFERENCES products(id),
    product_b   TEXT NOT NULL REFERENCES products(id),
    reason      TEXT NOT NULL,
    CHECK (product_a < product_b)
);
CREATE INDEX idx_contra_a ON contraindicated_pairs(product_a);
CREATE INDEX idx_contra_b ON contraindicated_pairs(product_b);
CREATE TABLE timing_rules (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    ingredient_a_class  TEXT NOT NULL,
    ingredient_b_class  TEXT NOT NULL,
    min_interval_hours  REAL NOT NULL,
    meal_constraint     TEXT,
    severity            TEXT NOT NULL CHECK (severity IN ('LOW','MODERATE')),
    suggestion_template TEXT NOT NULL
);

INSERT INTO ingredients (id, display_name, unit, ingredient_class, synthetic_threshold) VALUES
  ('ING-AcetamX',    'AcetamX (Synth)',      'mg',  'analgesic',      1200),
  ('ING-IbupX',      'IbupX (Synth)',        'mg',  'analgesic',      1300),
  ('ING-AspirinX',   'AspirinX (Synth)',     'mg',  'analgesic',       850),
  ('ING-NaproxX',    'NaproxX (Synth)',      'mg',  'analgesic',       650),
  ('ING-CaffeineX',  'CaffeineX (Synth)',    'mg',  'stimulant',       320),
  ('ING-DecongestX', 'DecongestX (Synth)',   'mg',  'decongestant',    240),
  ('ING-VitC',       'Vitamin C (Demo)',     'mg',  'vitaminc',       1400),
  ('ING-VitD',       'Vitamin D (Demo)',     'IU',  'vitamind',       3500),
  ('ING-VitB12',     'Vitamin B12 (Demo)',   'mcg', 'vitaminb12',      900),
  ('ING-VitK',       'Vitamin K (Demo)',     'mcg', 'vitamink',        260),
  ('ING-Folate',     'Folate (Synth)',       'mcg', 'folate',          750),
  ('ING-Iron',       'IronSynth (Demo)',     'mg',  'iron',             42),
  ('ING-Calcium',    'Calcium (Synth)',      'mg',  'calcium',        1600),
  ('ING-Magnesium',  'Magnesium (Synth)',    'mg',  'magnesium',       620),
  ('ING-Zinc',       'Zinc (Synth)',         'mg',  'zinc',             38),
  ('ING-Ginkgo',     'GinkgoSynth (Demo)',   'mg',  'ginkgo',          260),
  ('ING-StJohns',    'StJohnsSynth (Demo)',  'mg',  'stjohns',         650),
  ('ING-Valerian',   'ValerianSynth (Demo)', 'mg',  'sedative',        850),
  ('ING-Turmeric',   'TurmericSynth (Demo)','mg',  'turmeric',       1100),
  ('ING-Echinacea',  'EchinaceaSynth (Demo)','mg', 'echinacea',       650),
  ('ING-WarfarinX',  'WarfarinX (Synth)',    'mg',  'anticoag',          9),
  ('ING-LithiumX',   'LithiumX (Synth)',     'mg',  'lithium',         950),
  ('ING-DigoxX',     'DigoxX (Synth)',       'mcg', 'digox',           320),
  ('ING-MaoiX',      'MaoiX (Synth)',        'mg',  'maoi',             32),
  ('ING-FiberX',     'FiberSynth (Demo)',    'g',   'fiber',             9),
  ('ING-TetraX',     'TetraX (Synth)',       'mg',  'tetracyclineX',  1600);

INSERT INTO products (id, name, category, description, qr_payload) VALUES
  ('TD-001', 'PainAway (Demo)',        'OTC Analgesic (Demo)',   'Synthetic demo pain reliever', 'TD-001'),
  ('TD-002', 'ColdRelief (Demo)',      'OTC Analgesic (Demo)',   'Synthetic demo cold formula', 'TD-002'),
  ('TD-003', 'HeadachePlus (Demo)',    'OTC Analgesic (Demo)',   'Synthetic demo headache formula', 'TD-003'),
  ('TD-004', 'JointEase (Demo)',       'OTC Analgesic (Demo)',   'Synthetic demo joint formula', 'TD-004'),
  ('TD-005', 'AspirinX Daily (Demo)',  'OTC Analgesic (Demo)',   'Synthetic demo daily tablet', 'TD-005'),
  ('TD-006', 'NaproxX Relief (Demo)',  'OTC Analgesic (Demo)',   'Synthetic demo relief tablet', 'TD-006'),
  ('TD-025', 'DecongestX Cold (Demo)', 'OTC Analgesic (Demo)',   'Synthetic demo decongestant combo', 'TD-025'),
  ('TD-007', 'MultiVit Complete (Demo)','Vitamins & Minerals',   'Synthetic demo multivitamin', 'TD-007'),
  ('TD-008', 'VitC Boost (Demo)',      'Vitamins & Minerals',    'Synthetic demo vitamin C', 'TD-008'),
  ('TD-009', 'VitD Sunshine (Demo)',   'Vitamins & Minerals',    'Synthetic demo vitamin D', 'TD-009'),
  ('TD-010', 'IronPlus (Demo)',        'Vitamins & Minerals',    'Synthetic demo iron formula', 'TD-010'),
  ('TD-011', 'CalciumBone (Demo)',     'Vitamins & Minerals',    'Synthetic demo calcium formula', 'TD-011'),
  ('TD-012', 'MagnesiumCalm (Demo)',   'Vitamins & Minerals',    'Synthetic demo magnesium', 'TD-012'),
  ('TD-013', 'ZincShield (Demo)',      'Vitamins & Minerals',    'Synthetic demo zinc formula', 'TD-013'),
  ('TD-014', 'Prenatal (Demo)',        'Vitamins & Minerals',    'Synthetic demo prenatal blend', 'TD-014'),
  ('TD-015', 'K2 Bone (Demo)',         'Vitamins & Minerals',    'Synthetic demo K2 bone blend', 'TD-015'),
  ('TD-028', 'EnergyFocus (Demo)',     'Vitamins & Minerals',    'Synthetic demo energy blend', 'TD-028'),
  ('TD-016', 'GinkgoMind (Demo)',      'Herbal Supplements',     'Synthetic demo herbal blend', 'TD-016'),
  ('TD-017', 'StJohnsMood (Demo)',     'Herbal Supplements',     'Synthetic demo herbal blend', 'TD-017'),
  ('TD-018', 'ValerianSleep (Demo)',   'Herbal Supplements',     'Synthetic demo sleep blend', 'TD-018'),
  ('TD-019', 'TurmericJoint (Demo)',   'Herbal Supplements',     'Synthetic demo turmeric blend', 'TD-019'),
  ('TD-020', 'EchinaceaImmune (Demo)', 'Herbal Supplements',     'Synthetic demo immune blend', 'TD-020'),
  ('TD-026', 'FiberDaily (Demo)',      'Herbal Supplements',     'Synthetic demo fiber blend', 'TD-026'),
  ('TD-021', 'WarfarinX (Demo)',       'Demo Rx Analog',         'Synthetic demo Rx analog', 'TD-021'),
  ('TD-022', 'LithiumX (Demo)',        'Demo Rx Analog',         'Synthetic demo Rx analog', 'TD-022'),
  ('TD-023', 'DigoxX (Demo)',          'Demo Rx Analog',         'Synthetic demo Rx analog', 'TD-023'),
  ('TD-024', 'MaoiX (Demo)',           'Demo Rx Analog',         'Synthetic demo Rx analog', 'TD-024'),
  ('TD-027', 'TetraX (Demo)',          'Demo Rx Analog',         'Synthetic demo Rx analog', 'TD-027');

INSERT INTO product_ingredients (product_id, ingredient_id, demo_dose) VALUES
  ('TD-001', 'ING-AcetamX', 650), ('TD-001', 'ING-CaffeineX', 65),
  ('TD-002', 'ING-AcetamX', 500), ('TD-002', 'ING-DecongestX', 30), ('TD-002', 'ING-VitC', 100),
  ('TD-003', 'ING-AcetamX', 750), ('TD-003', 'ING-CaffeineX', 100),
  ('TD-004', 'ING-IbupX', 400),
  ('TD-005', 'ING-AspirinX', 100),
  ('TD-006', 'ING-NaproxX', 250),
  ('TD-025', 'ING-DecongestX', 60), ('TD-025', 'ING-AcetamX', 325),
  ('TD-007', 'ING-VitC', 500), ('TD-007', 'ING-VitD', 1000), ('TD-007', 'ING-VitB12', 250), ('TD-007', 'ING-Folate', 200), ('TD-007', 'ING-Zinc', 10),
  ('TD-008', 'ING-VitC', 1000),
  ('TD-009', 'ING-VitD', 2000),
  ('TD-010', 'ING-Iron', 27), ('TD-010', 'ING-VitC', 100),
  ('TD-011', 'ING-Calcium', 600), ('TD-011', 'ING-VitD', 800),
  ('TD-012', 'ING-Magnesium', 250),
  ('TD-013', 'ING-Zinc', 15), ('TD-013', 'ING-VitC', 200),
  ('TD-014', 'ING-Folate', 400), ('TD-014', 'ING-Iron', 27), ('TD-014', 'ING-Calcium', 200),
  ('TD-015', 'ING-VitK', 120), ('TD-015', 'ING-Calcium', 300), ('TD-015', 'ING-VitD', 500),
  ('TD-028', 'ING-CaffeineX', 200), ('TD-028', 'ING-VitB12', 500),
  ('TD-016', 'ING-Ginkgo', 120),
  ('TD-017', 'ING-StJohns', 300),
  ('TD-018', 'ING-Valerian', 500),
  ('TD-019', 'ING-Turmeric', 500),
  ('TD-020', 'ING-Echinacea', 300), ('TD-020', 'ING-VitC', 250),
  ('TD-026', 'ING-FiberX', 5),
  ('TD-021', 'ING-WarfarinX', 5),
  ('TD-022', 'ING-LithiumX', 600),
  ('TD-023', 'ING-DigoxX', 125),
  ('TD-024', 'ING-MaoiX', 15),
  ('TD-027', 'ING-TetraX', 500);

INSERT INTO contraindicated_pairs (product_a, product_b, reason) VALUES
  ('TD-002', 'TD-024', 'Demo MAOI analog combined with a demo decongestant — synthetic demo data'),
  ('TD-004', 'TD-022', 'Demo NSAID analog may raise demo serum levels — synthetic demo data'),
  ('TD-005', 'TD-006', 'Two demo analgesic analogs overlap in the synthetic pathway — synthetic demo data'),
  ('TD-005', 'TD-021', 'Both affect the synthetic clotting cascade — synthetic demo data'),
  ('TD-015', 'TD-021', 'Demo vitamin K blend opposes the demo anticoagulant analog — synthetic demo data'),
  ('TD-016', 'TD-021', 'Demo herbal blend adds to the synthetic bleeding-risk model — synthetic demo data'),
  ('TD-017', 'TD-021', 'Demo CYP induction interaction — synthetic demo data');

INSERT INTO timing_rules (ingredient_a_class, ingredient_b_class, min_interval_hours, meal_constraint, severity, suggestion_template) VALUES
  ('iron', 'calcium', 2, NULL, 'MODERATE', 'Take {A} at least 2 hours apart from {B} — absorption conflict (synthetic demo)'),
  ('iron', 'magnesium', 2, NULL, 'LOW', 'Take {A} at least 2 hours apart from {B} — absorption conflict (synthetic demo)'),
  ('tetracyclineX', 'calcium', 3, 'before_meals', 'MODERATE', 'Take {A} on an empty stomach, 30 min before meals, and at least 3 hours apart from {B} (synthetic demo)'),
  ('digox', 'fiber', 2, NULL, 'LOW', 'Take {A} at least 2 hours apart from {B} — absorption conflict (synthetic demo)'),
  ('zinc', 'calcium', 2, NULL, 'LOW', 'Take {A} at least 2 hours apart from {B} — absorption conflict (synthetic demo)'),
  ('zinc', 'iron', 2, NULL, 'LOW', 'Take {A} at least 2 hours apart from {B} — absorption conflict (synthetic demo)'),
  ('sedative', 'stimulant', 6, NULL, 'LOW', 'Keep {A} for the evening and {B} for the morning, at least 6 hours apart (synthetic demo)'),
  ('stimulant', 'decongestant', 4, NULL, 'LOW', 'Space {A} and {B} at least 4 hours apart — overlapping demo stimulant effect (synthetic demo)'),
  ('digox', 'calcium', 2, NULL, 'MODERATE', 'Take {A} at least 2 hours apart from {B} — absorption conflict (synthetic demo)'),
  ('calcium', 'magnesium', 2, 'after_meals', 'LOW', 'Take {A} and {B} after meals, at least 2 hours apart (synthetic demo)');
`;
