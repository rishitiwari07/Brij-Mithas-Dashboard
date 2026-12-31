/**
 * Section 2 configuration rules.
 *
 * Run: node --test src/lib/section2-cards.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  emptySection2CardsConfig,
  normalizeSection2CardsConfig,
  section2CardsConfigsEqual,
} from "./section2-cards.ts";

test("empty Section 2 config never re-enables auto mode", () => {
  const config = emptySection2CardsConfig();
  assert.equal(config.autoMode, false);

  const normalized = normalizeSection2CardsConfig({ ...config, autoMode: true });
  assert.equal(normalized.autoMode, false);
});

test("equality: identical configs compare equal (extra noise ignored)", () => {
  const config = normalizeSection2CardsConfig(emptySection2CardsConfig());
  assert.equal(
    section2CardsConfigsEqual(config, { ...config, irrelevant: "noise" }),
    true
  );
});

test("equality: a changed heading marks the draft dirty", () => {
  const saved = normalizeSection2CardsConfig(emptySection2CardsConfig());
  const draft = { ...saved, heading: "New heading" };
  assert.equal(section2CardsConfigsEqual(saved, draft), false);
});
