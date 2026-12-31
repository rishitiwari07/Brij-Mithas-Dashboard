/**
 * Section 7 banner configuration rules.
 *
 * Run: node --test src/lib/section7-banner.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  emptySection7BannerConfig,
  normalizeSection7BannerConfig,
  section7AssignmentError,
} from "./section7-banner.ts";

test("empty Section 7 config is a v1 config with no banners", () => {
  assert.deepEqual(emptySection7BannerConfig(), { version: 1, banners: [] });
});

test("normalizer keeps only valid, fully-assigned banners", () => {
  const config = normalizeSection7BannerConfig({
    version: 1,
    banners: [
      {
        id: " b1 ",
        imageUrl: " https://cdn.example/one.png ",
        objectKey: "home-banners/r1/section7/one.png",
        tabIds: [" t1 ", "t1", "t2"],
      },
      // Missing image → dropped.
      { id: "b2", imageUrl: "", objectKey: null, tabIds: ["t1"] },
      // No tab and not all-tabs → dropped.
      { id: "b3", imageUrl: "https://cdn.example/two.png", objectKey: null, tabIds: [] },
      // Non-object entries are ignored.
      "not-an-object",
    ],
  });

  assert.deepEqual(config, {
    version: 1,
    banners: [
      {
        id: "b1",
        imageUrl: "https://cdn.example/one.png",
        objectKey: "home-banners/r1/section7/one.png",
        tabIds: ["t1", "t2"],
        assignAllTabs: false,
      },
    ],
  });
});

test("a legacy single-tabId banner migrates into tabIds", () => {
  const config = normalizeSection7BannerConfig({
    banners: [
      { imageUrl: "https://cdn.example/legacy.png", tabId: " t9 " },
    ],
  });
  assert.deepEqual(config.banners[0].tabIds, ["t9"]);
  assert.equal(config.banners[0].assignAllTabs, false);
});

test("an all-tabs banner is kept with no tabs", () => {
  const config = normalizeSection7BannerConfig({
    banners: [
      {
        id: "all",
        imageUrl: "https://cdn.example/all.png",
        assignAllTabs: true,
        tabIds: ["ignored"],
      },
    ],
  });
  assert.equal(config.banners.length, 1);
  assert.equal(config.banners[0].assignAllTabs, true);
  assert.deepEqual(config.banners[0].tabIds, []);
});

test("junk payloads normalize to an empty config", () => {
  for (const value of [null, undefined, "", 42, [], { banners: "nope" }]) {
    assert.deepEqual(normalizeSection7BannerConfig(value), {
      version: 1,
      banners: [],
    });
  }
});

test("a banner without an id gets a stable positional id", () => {
  const config = normalizeSection7BannerConfig({
    banners: [{ imageUrl: "https://cdn.example/one.png", tabIds: ["t1"] }],
  });
  assert.equal(config.banners[0].id, "s7-0");
  assert.deepEqual(config.banners[0].tabIds, ["t1"]);
  assert.equal(config.banners[0].objectKey, null);
  assert.equal(config.banners[0].assignAllTabs, false);
});

test("assignment rule: each banner needs a tab and a tab belongs to one banner", () => {
  const tabs = ["t1", "t2", "t3"];

  // Valid: 3 banners on 3 distinct tabs.
  const valid = normalizeSection7BannerConfig({
    banners: [
      { imageUrl: "https://cdn.example/a.png", tabIds: ["t1"] },
      { imageUrl: "https://cdn.example/b.png", tabIds: ["t2"] },
      { imageUrl: "https://cdn.example/c.png", tabIds: ["t3"] },
    ],
  });
  assert.equal(section7AssignmentError(valid, tabs.length), null);

  // One banner covering two tabs is valid; another banner may take the third.
  const multi = normalizeSection7BannerConfig({
    banners: [
      { imageUrl: "https://cdn.example/a.png", tabIds: ["t1", "t2"] },
      { imageUrl: "https://cdn.example/b.png", tabIds: ["t3"] },
    ],
  });
  assert.equal(section7AssignmentError(multi, tabs.length), null);

  // Duplicate tab across banners → error.
  const duplicate = normalizeSection7BannerConfig({
    banners: [
      { imageUrl: "https://cdn.example/a.png", tabIds: ["t1", "t2"] },
      { imageUrl: "https://cdn.example/b.png", tabIds: ["t2"] },
    ],
  });
  assert.ok(
    section7AssignmentError(duplicate, tabs.length)?.includes("only one banner")
  );

  // A tab-specific banner with no tab → error.
  const noTab = normalizeSection7BannerConfig({
    banners: [{ imageUrl: "https://cdn.example/a.png", assignAllTabs: true }],
  });
  // All-tabs is fine...
  assert.equal(section7AssignmentError(noTab, tabs.length), null);
  // ...but a hand-built config without tabs is refused.
  assert.ok(
    section7AssignmentError(
      { version: 1, banners: [{ ...noTab.banners[0], assignAllTabs: false }] },
      tabs.length
    )?.includes("at least one tab")
  );

  // More tab-specific banners than tabs → error.
  const tooMany = normalizeSection7BannerConfig({
    banners: [
      { imageUrl: "https://cdn.example/a.png", tabIds: ["t1"] },
      { imageUrl: "https://cdn.example/b.png", tabIds: ["t2"] },
      { imageUrl: "https://cdn.example/c.png", tabIds: ["t3"] },
      { imageUrl: "https://cdn.example/d.png", tabIds: ["t1"] },
    ],
  });
  assert.ok(section7AssignmentError(tooMany, tabs.length)?.includes("at most"));

  // Empty banners are always fine.
  assert.equal(section7AssignmentError(emptySection7BannerConfig(), 0), null);
});

test("all-tabs banners do not consume a tab's slot", () => {
  const config = normalizeSection7BannerConfig({
    banners: [
      { imageUrl: "https://cdn.example/all.png", assignAllTabs: true },
      { imageUrl: "https://cdn.example/a.png", tabIds: ["t1"] },
    ],
  });
  // One all-tabs banner + one tab-specific banner on a single-tab restaurant.
  assert.equal(section7AssignmentError(config, 1), null);
});
