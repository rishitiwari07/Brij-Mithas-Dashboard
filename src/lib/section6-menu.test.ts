/**
 * Section 6 menu-section configuration rules.
 *
 * Run: node --test src/lib/section6-menu.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  SECTION6_DEFAULT_PRODUCT_COUNT,
  SECTION6_PRODUCT_COUNT_MAX,
  SECTION6_PRODUCT_COUNT_MIN,
  clampProductCount,
  emptySection6MenuConfig,
  mergeSection6Menus,
  normalizeSection6MenuConfig,
  section6MenuConfigsEqual,
  section6Summary,
} from "./section6-menu.ts";

test("empty Section 6 config is a v3 config with no menus", () => {
  assert.deepEqual(emptySection6MenuConfig(), { version: 3, menus: [] });
});

test("v3 config keeps the saved order and drops duplicate ids", () => {
  const config = normalizeSection6MenuConfig({
    version: 3,
    menus: [
      {
        categoryId: " c2 ",
        categoryName: " Fries ",
        productCount: 3,
        visible: false,
        products: [
          { itemId: "i1", badgeEnabled: true, badgeText: "Popular", badgeTone: "mint" },
        ],
      },
      { categoryId: "c1", categoryName: "Momos", productCount: 5 },
      // Duplicate id: the first position/flag wins.
      { categoryId: "c2", categoryName: "Fries again", productCount: 9 },
    ],
  });

  assert.equal(config.version, 3);
  assert.deepEqual(
    config.menus.map((menu) => menu.categoryId),
    ["c2", "c1"]
  );
  assert.equal(config.menus[0].categoryName, "Fries");
  assert.equal(config.menus[0].productCount, 3);
  assert.equal(config.menus[0].visible, false);
  // Missing `visible` means visible, so older payloads keep rendering.
  assert.equal(config.menus[1].visible, true);
  // Menus without a products field get an empty override list.
  assert.deepEqual(config.menus[1].products, []);
});

test("legacy v1 single-menu config becomes one visible menu", () => {
  const config = normalizeSection6MenuConfig({
    categoryId: "c1",
    categoryName: "Momos",
    productCount: 4,
    menuOrder: ["c1"],
  });

  assert.deepEqual(config, {
    version: 3,
    menus: [
      {
        categoryId: "c1",
        categoryName: "Momos",
        productCount: 4,
        visible: true,
        products: [],
        tabIds: [],
      },
    ],
  });
});

test("junk payloads normalize to an empty config", () => {
  for (const value of [null, undefined, "", 42, [], { menus: "nope" }]) {
    assert.deepEqual(normalizeSection6MenuConfig(value), {
      version: 3,
      menus: [],
    });
  }
  // Entries without a usable category id are ignored.
  assert.deepEqual(
    normalizeSection6MenuConfig({ menus: [{ categoryName: "No id" }] }).menus,
    []
  );
});

test("product counts are clamped to 1..50 and to the menu's active count", () => {
  assert.equal(clampProductCount(0), SECTION6_PRODUCT_COUNT_MIN);
  assert.equal(clampProductCount(-4), SECTION6_PRODUCT_COUNT_MIN);
  assert.equal(clampProductCount(999), SECTION6_PRODUCT_COUNT_MAX);
  assert.equal(clampProductCount(7.6), 8);
  assert.equal(clampProductCount(undefined), SECTION6_DEFAULT_PRODUCT_COUNT);
  assert.equal(clampProductCount(Number.NaN), SECTION6_DEFAULT_PRODUCT_COUNT);

  // Never above the real number of active products in that menu.
  assert.equal(clampProductCount(7, 3), 3);
  assert.equal(clampProductCount(2, 0), 1);
});

test("badge overrides are parsed, deduped, trimmed and tone-validated", () => {
  const config = normalizeSection6MenuConfig({
    menus: [
      {
        categoryId: "c1",
        categoryName: "Momos",
        products: [
          { itemId: " i1 ", badgeEnabled: false, badgeText: "  Top Choice  ", badgeTone: "lavender" },
          { itemId: "i1", badgeEnabled: true, badgeText: "Duplicate", badgeTone: "sky" },
          { itemId: "i2", badgeEnabled: true, badgeText: "Bad tone", badgeTone: "neon" },
          { itemId: "i3", badgeEnabled: true, badgeTone: "brand" },
          { itemId: "", badgeEnabled: true, badgeText: "No id", badgeTone: "dark" },
          "not-an-object",
        ],
      },
    ],
  });

  assert.deepEqual(config.menus[0].products, [
    { itemId: "i1", badgeEnabled: false, badgeText: "Top Choice", badgeTone: "lavender" },
    { itemId: "i2", badgeEnabled: true, badgeText: "Bad tone", badgeTone: "dark" },
    { itemId: "i3", badgeEnabled: true, badgeText: "Bestseller", badgeTone: "brand" },
  ]);
});

test("merge keeps saved order/visibility/badges, drops deleted menus, appends new ones", () => {
  const merged = mergeSection6Menus(
    normalizeSection6MenuConfig({
      menus: [
        {
          categoryId: "c2",
          categoryName: "Old fries",
          productCount: 2,
          visible: false,
          products: [
            { itemId: "i-fries", badgeEnabled: true, badgeText: "Popular", badgeTone: "mint" },
          ],
        },
        { categoryId: "c9", categoryName: "Deleted", productCount: 5, visible: true },
        { categoryId: "c1", categoryName: "Momos", productCount: 10, visible: true },
      ],
    }),
    [
      { id: "c1", name: "Momos" },
      { id: "c2", name: "Fries" },
      { id: "c3", name: "Burger" },
      { id: "c4", name: "Empty" },
    ],
    { c1: 4, c2: 5, c3: 2, c4: 0 }
  );

  assert.deepEqual(
    merged.menus.map((menu) => menu.categoryId),
    ["c2", "c1", "c3", "c4"]
  );
  // Hidden stays hidden; the saved count stays inside the real menu size.
  assert.equal(merged.menus[0].visible, false);
  assert.equal(merged.menus[0].productCount, 2);
  assert.equal(merged.menus[0].categoryName, "Fries");
  // Badge overrides ride along with the kept menu.
  assert.deepEqual(merged.menus[0].products, [
    { itemId: "i-fries", badgeEnabled: true, badgeText: "Popular", badgeTone: "mint" },
  ]);
  assert.equal(merged.menus[1].productCount, 4);
  // New menus are appended visible, capped at their real active count.
  assert.equal(merged.menus[2].visible, true);
  assert.equal(merged.menus[2].productCount, 2);
  assert.equal(merged.menus[3].productCount, 1);
  assert.deepEqual(merged.menus[3].products, []);
  // Deleted categories are gone.
  assert.equal(
    merged.menus.some((menu) => menu.categoryId === "c9"),
    false
  );
});

test("merge with no saved config lists every menu visible with the default count", () => {
  const merged = mergeSection6Menus(
    emptySection6MenuConfig(),
    [
      { id: "c1", name: "Momos" },
      { id: "c2", name: "Fries" },
    ],
    { c1: 8, c2: 3 }
  );

  assert.deepEqual(merged.menus, [
    {
      categoryId: "c1",
      categoryName: "Momos",
      productCount: SECTION6_DEFAULT_PRODUCT_COUNT,
      visible: true,
      products: [],
      tabIds: [],
    },
    {
      categoryId: "c2",
      categoryName: "Fries",
      productCount: 3,
      visible: true,
      products: [],
      tabIds: [],
    },
  ]);
});

test("equality tracks order, count, visibility and badges", () => {
  const base = normalizeSection6MenuConfig({
    menus: [
      {
        categoryId: "c1",
        categoryName: "Momos",
        productCount: 3,
        products: [{ itemId: "i1", badgeEnabled: true, badgeText: "Top Choice", badgeTone: "mint" }],
      },
      { categoryId: "c2", categoryName: "Fries", productCount: 5, visible: true },
    ],
  });

  assert.equal(
    section6MenuConfigsEqual(base, normalizeSection6MenuConfig(base)),
    true
  );

  const reordered = { ...base, menus: [base.menus[1], base.menus[0]] };
  assert.equal(section6MenuConfigsEqual(base, reordered), false);

  const hidden = {
    ...base,
    menus: [{ ...base.menus[0], visible: false }, base.menus[1]],
  };
  assert.equal(section6MenuConfigsEqual(base, hidden), false);

  const recounted = {
    ...base,
    menus: [{ ...base.menus[0], productCount: 4 }, base.menus[1]],
  };
  assert.equal(section6MenuConfigsEqual(base, recounted), false);

  const rebadged = {
    ...base,
    menus: [
      {
        ...base.menus[0],
        products: [
          {
            itemId: "i1",
            badgeEnabled: true,
            badgeText: "Popular",
            badgeTone: "mint" as const,
          },
        ],
      },
      base.menus[1],
    ],
  };
  assert.equal(section6MenuConfigsEqual(base, rebadged), false);

  const retabbed = {
    ...base,
    menus: [
      { ...base.menus[0], tabIds: ["t1"] },
      base.menus[1],
    ],
  };
  assert.equal(section6MenuConfigsEqual(base, retabbed), false);
});

test("tab assignments are parsed, deduped, trimmed and carried through merge", () => {
  const config = normalizeSection6MenuConfig({
    menus: [
      {
        categoryId: "c1",
        categoryName: "Momos",
        tabIds: [" t1 ", "t2", "t1", "", 42],
      },
      { categoryId: "c2", categoryName: "Fries" },
    ],
  });

  assert.deepEqual(config.menus[0].tabIds, ["t1", "t2"]);
  // Missing tabIds → empty (shows on every tab).
  assert.deepEqual(config.menus[1].tabIds, []);

  const merged = mergeSection6Menus(
    config,
    [
      { id: "c1", name: "Momos" },
      { id: "c2", name: "Fries" },
      { id: "c3", name: "Burger" },
    ],
    { c1: 3, c2: 2, c3: 4 }
  );

  // Saved assignments ride along; new menus start unassigned (all tabs).
  assert.deepEqual(merged.menus[0].tabIds, ["t1", "t2"]);
  assert.deepEqual(merged.menus[1].tabIds, []);
  assert.deepEqual(merged.menus[2].tabIds, []);
});

test("summary names the visible menus in order and counts hidden ones", () => {
  const config = normalizeSection6MenuConfig({
    menus: [
      { categoryId: "c2", categoryName: "Fries", productCount: 3, visible: true },
      { categoryId: "c1", categoryName: "Momos", productCount: 5, visible: true },
      { categoryId: "c3", categoryName: "Burger", productCount: 5, visible: false },
    ],
  });

  assert.equal(
    section6Summary(config),
    "2 menus will appear below Section 5, in this order: Fries, Momos. 1 menu is hidden."
  );

  assert.equal(
    section6Summary(
      normalizeSection6MenuConfig({
        menus: [
          { categoryId: "c1", categoryName: "Momos", productCount: 5, visible: true },
        ],
      })
    ),
    "1 menu will appear below Section 5, in this order: Momos."
  );

  assert.match(section6Summary(emptySection6MenuConfig()), /^No menus found/);
  assert.match(
    section6Summary(
      normalizeSection6MenuConfig({
        menus: [
          { categoryId: "c1", categoryName: "Momos", productCount: 5, visible: false },
        ],
      })
    ),
    /^Every menu is hidden/
  );
});
