# Product Steering — TempoDose Lab

**Applies to:** All features, all files, all agent runs  
**Last updated:** 2026-12-04

---

## Purpose

TempoDose Lab is a Kiroween 2026 hackathon demonstration. It shows how in-browser SQLite (sql.js) can power a drug-use-review (DUR)-style interaction checker using entirely synthetic data. The product exists to demonstrate the technology, not to provide real medical guidance.

---

## Synthetic Data Policy

**Every product, ingredient, dose value, interaction rule, and warning text in this application is fictional and synthetic.** The catalog is a demo artifact with no relationship to any real pharmaceutical product, supplement, or clinical guideline.

Rules:
- All product display names MUST include the word "(Demo)" or the suffix "X (Synth)" or similar clear fabrication marker.
- All ingredient display names MUST include "(Demo)" or "(Synth)".
- Numeric dose values and thresholds MUST NOT match real pharmacopoeial values, even by coincidence; use round numbers or clearly fabricated values (e.g., 350 mg, 1200 IU, 0.42 g).
- Interaction reason text MUST include the phrase "synthetic demo data" or "synthetic" at minimum.
- No real brand names (Tylenol, Advil, Lipitor, etc.) MAY appear anywhere in the codebase, seed data, UI text, or documentation.

---

## Disclaimer Wording

The following disclaimer text is canonical and must be used verbatim wherever a disclaimer is required:

> ⚠ TempoDose Lab uses a synthetic demo catalog. This is not medical advice and contains no real patient data.

For the printed checklist, the extended form is required:

> This output is based on synthetic demo data and is NOT medical advice. TempoDose Lab is a hackathon demonstration. Always consult a qualified healthcare professional before changing medications or supplements.

---

## Tone and Framing

- Warn clearly, not alarmingly. Warning cards surface findings; they do not diagnose.
- Label every finding with the type badge AND the word "Demo" or "Synthetic" so users cannot mistake it for clinical output.
- Do not use imperative clinical language ("Do not take", "Stop taking"). Use framing like "Potential duplicate detected (synthetic demo)" and "Consider discussing with your clinician".
- The "discuss with your clinician" checklist export framing is intentional — it positions the tool as a conversation-starter, not a decision-maker.

---

## Out of Scope (Do Not Build)

- Real drug databases (RxNorm, DrugBank, FDA NDC, etc.)
- User accounts, login, or any form of session persistence beyond browser memory
- Network calls that transmit user selections to any external server
- Dosing calculators based on weight, age, or any patient-identifiable attribute
- Any feature that could be mistaken for a production clinical decision-support tool
