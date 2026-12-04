// REQ-002 QR pipeline fallback test: with BarcodeDetector absent, jsQR must
// process frames without throwing (blank frame -> null), and a generated
// QR frame for a demo payload must decode back to that payload.
import { test } from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import qrcode from "qrcode-generator";

test("REQ-002 jsQR fallback: blank frame returns null without throwing", () => {
  const blank = new Uint8ClampedArray(4 * 4 * 4).fill(255);
  assert.equal(jsQR(blank, 4, 4), null);
});

test("REQ-002 jsQR fallback: generated TD-002 QR frame decodes to TD-002", () => {
  const qr = qrcode(0, "M");
  qr.addData("TD-002");
  qr.make();
  const modules = qr.getModuleCount();
  const scale = 8;
  const margin = 4;
  const size = (modules + margin * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < modules; y++) {
    for (let x = 0; x < modules; x++) {
      if (!qr.isDark(y, x)) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const px = (x + margin) * scale + dx;
          const py = (y + margin) * scale + dy;
          const i = (py * size + px) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
      }
    }
  }
  const decoded = jsQR(data, size, size);
  assert.ok(decoded, "jsQR should decode the generated frame");
  assert.equal(decoded.data, "TD-002");
});
