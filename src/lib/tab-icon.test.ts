import assert from "node:assert";
import {
  sanitizeSvgText,
  validatePastedIcon,
  lucideNameFromUrl,
  svgToDataUrl,
  MAX_SVG_BYTES,
} from "./tab-icon.ts";

// sanitize: good SVG
const good = sanitizeSvgText(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'
);
assert.equal(good.ok, true, "good svg accepted");

// reject script
assert.equal(sanitizeSvgText('<svg><script>alert(1)</script></svg>').ok, false);

// reject event handler
assert.equal(sanitizeSvgText('<svg onload="alert(1)"></svg>').ok, false);

// reject external href
assert.equal(
  sanitizeSvgText('<svg><a href="https://evil.com">x</a></svg>').ok,
  false
);

// reject non-svg
assert.equal(sanitizeSvgText("<html><body>x</body></html>").ok, false);

// paste lucide url
const lucide = validatePastedIcon("https://lucide.dev/icons/coffee");
assert.equal(lucide.ok, true);
assert.equal(lucideNameFromUrl("https://lucide.dev/icons/coffee"), "coffee");

// paste svg data url
const rawSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>';
const dataUrl = svgToDataUrl(rawSvg);
const pasted = validatePastedIcon(dataUrl);
assert.equal(pasted.ok, true, "data url accepted");

// reject javascript url
assert.equal(validatePastedIcon("javascript:alert(1)").ok, false);

// size cap constant
assert.equal(MAX_SVG_BYTES, 100 * 1024);

console.log("tab-icon checks passed");
