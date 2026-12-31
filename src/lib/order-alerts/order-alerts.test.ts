import assert from "node:assert";
import {
  buildOrderAnnouncement,
  buildOrderAnnouncementSegments,
  containsDevanagari,
  estimateSpeechMs,
  formatEnglishInteger,
  formatHindiInteger,
  formatSpokenAmount,
  normalizeAnnouncementLang,
  toAnnouncementLanguage,
  type AnnouncementSegment,
} from "./announcement.ts";
import {
  createOrderAlertsEngine,
  isEligibleNewOrder,
  type AlertSoundPlayer,
  type AlertSpeechEngine,
} from "./engine.ts";
import { toOrderNotificationMode, type OrderAlertOrder } from "./types.ts";
import {
  buildDemoAnnouncement,
  createDemoPlayer,
  DEMO_SAMPLE_ORDER,
  type DemoKind,
} from "./demo.ts";
import {
  createWebSpeechEngine,
  getSpeechVoiceSupport,
  pickVoiceFor,
  SPEECH_PRIORITY_REAL,
  SpeechVoiceUnavailableError,
} from "./speech.ts";

// ---------------------------------------------------------------------------
// Fakes: deterministic manual timers, controllable speech engine.
// ---------------------------------------------------------------------------

let orderCounter = 0;
function makeOrder(overrides: Partial<OrderAlertOrder> = {}): OrderAlertOrder {
  orderCounter += 1;
  return {
    id: `order-${orderCounter}`,
    order_code: String(100 + orderCounter),
    status: "new",
    source: "online",
    items: [{ name: "Paneer Butter Masala", quantity: 1 }],
    total: 450,
    final_total: 450,
    ...overrides,
  };
}

type TimerHandle = ReturnType<typeof setTimeout>;

const EN_DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
/** The spoken form of an order code ("1042" → "one zero four two"). */
function spokenCode(code: string | null | undefined): string {
  return (code ?? "")
    .replace(/\d/g, (digit) => ` ${EN_DIGITS[Number(digit)]} `)
    .replace(/\s+/g, " ")
    .trim();
}

function createManualTimers() {
  const timers = new Map<object, { fn: () => void; due: number }>();
  let nextId = 1;
  let nowMs = 0;
  const setTimeout = (fn: () => void, ms?: number): TimerHandle => {
    const handle = { seq: nextId++ } as unknown as TimerHandle;
    timers.set(handle, { fn, due: nowMs + (ms ?? 0) });
    return handle;
  };
  const clearTimeout = (id: TimerHandle | undefined) => {
    if (id) timers.delete(id as unknown as object);
  };
  /** Fire every timer that has come due, earliest first, settling between runs. */
  const advance = async (ms: number) => {
    nowMs += ms;
    for (let guard = 0; guard < 1000; guard += 1) {
      const due = [...timers.entries()]
        .filter(([, t]) => t.due <= nowMs)
        .sort((a, b) => a[1].due - b[1].due);
      if (due.length === 0) break;
      const [id, timer] = due[0];
      timers.delete(id);
      timer.fn();
      await Promise.resolve();
    }
  };
  return { setTimeout, clearTimeout, advance };
}

function createFakeSpeech(supported = true): AlertSpeechEngine & {
  spoken: string[];
  calls: Array<{ segments: AnnouncementSegment[]; primaryLang?: "en" | "hi"; text: string }>;
  finishNext: (error?: unknown) => void;
  failNext: () => void;
  cancelledCount: () => number;
  pendingCallbacks: () => number;
} {
  const spoken: string[] = [];
  const calls: Array<{ segments: AnnouncementSegment[]; primaryLang?: "en" | "hi"; text: string }> = [];
  const queue: Array<{ segments: AnnouncementSegment[]; onDone: (error?: unknown) => void; primaryLang?: "en" | "hi" }> = [];
  let failNext = false;
  let cancelled = 0;

  const start = (
    segments: AnnouncementSegment[],
    onDone: (error?: unknown) => void,
    primaryLang?: "en" | "hi"
  ) => {
    if (failNext) {
      failNext = false;
      onDone(new Error("speech engine failure"));
      return;
    }
    const text = segments.map((segment) => segment.text).join(" ");
    spoken.push(text);
    calls.push({ segments, primaryLang, text });
    queue.push({ segments, onDone, primaryLang });
  };

  return {
    spoken,
    calls,
    supported: () => supported,
    speak(text, onDone) {
      start([{ text, lang: "en" }], onDone, "en");
    },
    speakSegments(segments, onDone, options) {
      start(segments, onDone, options?.primaryLang);
    },
    cancel() {
      cancelled += 1;
      queue.length = 0;
    },
    finishNext(error?: unknown) {
      const entry = queue.shift();
      if (entry) entry.onDone(error);
    },
    failNext: () => {
      failNext = true;
    },
    cancelledCount: () => cancelled,
    pendingCallbacks: () => queue.length,
  };
}

function createTestEngine(mode: "ring" | "ring_voice") {
  const timers = createManualTimers();
  const speech = createFakeSpeech(true);
  let rings = 0;
  const engine = createOrderAlertsEngine({
    sound: { play: () => void (rings += 1) } satisfies AlertSoundPlayer,
    speech,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    warn: () => {}, // watchdog / backlog warnings are expected in these tests
  });
  engine.setMode(mode);
  return { engine, speech, timers, ringsPlayed: () => rings };
}

// ---------------------------------------------------------------------------
// A. Announcement formatter
// ---------------------------------------------------------------------------

{
  const order = makeOrder({ order_code: "101", items: [{ name: "Coke", quantity: 1 }], total: 30, final_total: 30 });
  assert.equal(
    buildOrderAnnouncement(order, "INR"),
    "New order received. Order number one zero one. One Coke. Total: thirty rupees.",
    "single-item order: digits read one by one, amount in words"
  );
}

{
  const order = makeOrder({
    order_code: "125",
    items: [
      { name: "Paneer Butter Masala", quantity: 1 },
      { name: "Butter Naan", quantity: 2 },
      { name: "Coke", quantity: 1 },
    ],
    total: 450,
    final_total: 450,
  });
  assert.equal(
    buildOrderAnnouncement(order, "INR"),
    "New order received. Order number one two five. One Paneer Butter Masala, two Butter Naan, and one Coke. Total: four hundred fifty rupees.",
    "multi-item order with quantities"
  );
}

{
  const order = makeOrder({
    items: Array.from({ length: 14 }, (_, i) => ({ name: `Item ${i + 1}`, quantity: 1 })),
  });
  const text = buildOrderAnnouncement(order, "INR") ?? "";
  assert.ok(text.includes("one Item 10"), "the first ten items are named");
  assert.ok(text.includes("and four more items."), "overflow items are summarised");
  assert.ok(!text.includes("Item 11"), "items past the cap are never read out");
}

{
  const order = makeOrder({ order_code: null });
  const text = buildOrderAnnouncement(order, "INR") ?? "";
  assert.ok(!text.includes("Order number"), "missing order number: the clause is omitted");
  assert.ok(text.includes("New order received."), "missing order number: the rest still works");
}

{
  const order = makeOrder({
    order_code: "109",
    items: [
      { name: "", quantity: 2 },
      { quantity: 3 },
      { name: "Valid Item", quantity: 2 },
      { name: "Zero", quantity: 0 },
      { name: "Negative", quantity: -1 },
      { name: "NaN", quantity: Number.NaN },
    ],
    total: null,
    final_total: null,
  });
  assert.equal(
    buildOrderAnnouncement(order, "INR"),
    "New order received. Order number one zero nine. Two Valid Item.",
    "invalid line items skipped; missing total omitted — nothing invented"
  );
}

assert.equal(buildOrderAnnouncement(null as unknown as OrderAlertOrder, "INR"), null, "null order");
assert.equal(
  buildOrderAnnouncement(
    { id: "x", order_code: null, status: "new", source: null, items: [], total: null, final_total: null },
    "INR"
  ),
  null,
  "nothing speakable → null (ring-only fallback)"
);

{
  const order = makeOrder({ total: 500, final_total: 450, items: [] });
  const text = buildOrderAnnouncement(order, "INR") ?? "";
  assert.ok(text.includes("four hundred fifty rupees"), "final_total is the announced amount");
  assert.ok(!text.includes("five hundred"), "pre-discount total is not announced");
}

assert.equal(formatSpokenAmount(450, "INR"), "four hundred fifty rupees", "whole rupees");
assert.equal(
  formatSpokenAmount(450.5, "INR"),
  "four hundred fifty rupees and fifty paise",
  "paise only when present"
);
assert.equal(formatSpokenAmount(12, "USD"), "twelve dollars", "USD");
assert.equal(formatSpokenAmount(12, "AED"), "twelve dirhams", "AED");
assert.ok(formatSpokenAmount(450, "GBP").includes("GBP"), "unknown currency speaks its code");
assert.ok(formatSpokenAmount(-5, "INR").startsWith("minus"), "negative amounts are marked");

// --- Hindi: natural Devanagari, Hindi number words, Indian currency names ---
assert.equal(formatHindiInteger(0), "शून्य");
assert.equal(formatHindiInteger(7), "सात");
assert.equal(formatHindiInteger(42), "बयालीस");
assert.equal(formatHindiInteger(450), "चार सौ पचास");
assert.equal(formatHindiInteger(1042), "एक हज़ार बयालीस");
assert.equal(formatEnglishInteger(1042), "one thousand forty-two");
assert.equal(formatEnglishInteger(450), "four hundred fifty");
assert.equal(formatSpokenAmount(450, "INR", "hindi"), "चार सौ पचास रुपये", "Hindi rupees");
assert.equal(
  formatSpokenAmount(450.5, "INR", "hindi"),
  "चार सौ पचास रुपये और पचास पैसे",
  "Hindi paise only when present"
);
assert.equal(formatSpokenAmount(12, "USD", "hindi"), "बारह डॉलर", "Hindi USD name");
assert.ok(formatSpokenAmount(-5, "INR", "hindi").startsWith("माइनस"), "Hindi negative marker");

{
  // Full Hindi announcement: natural grammar, Devanagari, Hindi number words.
  const order = makeOrder({
    order_code: "1042",
    items: [
      { name: "Butter Naan", quantity: 2 },
      { name: "Paneer Butter Masala", quantity: 1 },
    ],
    total: 450,
    final_total: 450,
  });
  const text = buildOrderAnnouncement(order, "INR", "hindi") ?? "";
  assert.ok(text.includes("नया ऑर्डर आया है।"), "Hindi opening");
  assert.ok(text.includes("ऑर्डर नंबर एक शून्य चार दो।"), "order code read digit by digit in Hindi");
  assert.ok(text.includes("दो Butter Naan"), "Hindi quantity + preserved product name");
  assert.ok(text.includes("और एक Paneer Butter Masala."), "Hindi connector");
  assert.ok(text.includes("कुल रकम चार सौ पचास रुपये।"), "Hindi total in words");
  assert.ok(!text.includes("rupees"), "no English currency word leaks into Hindi");
  assert.ok(containsDevanagari(text), "Hindi sentence really uses Devanagari");
}

{
  // Segment plan: Hindi sentences are tagged "hi"; Latin product names keep an
  // English voice, so a Hindi sentence is never read by an American voice.
  const order = makeOrder({
    order_code: "1042",
    items: [
      { name: "Butter Naan", quantity: 2 },
      { name: "Paneer Butter Masala", quantity: 1 },
    ],
    total: 450,
    final_total: 450,
  });
  const segments = buildOrderAnnouncementSegments(order, "INR", "hindi");
  assert.deepEqual(
    segments.map((segment) => segment.lang),
    ["hi", "en", "hi", "en", "hi"],
    "Hindi sentence / English product names / Hindi total"
  );
  for (let i = 1; i < segments.length; i += 1) {
    assert.notEqual(
      segments[i].lang,
      segments[i - 1].lang,
      "adjacent segments are merged — no duplicate-language boundaries"
    );
  }
  assert.ok(segments[0].text.startsWith("नया ऑर्डर आया है।"), "Hindi opening segment");
  assert.ok(segments[0].text.includes("एक शून्य चार दो"), "Hindi order number segment");
  assert.equal(segments[1].text, "Butter Naan", "English product name isolated");
  assert.ok(segments[4].text.startsWith("कुल रकम"), "Hindi total segment");
}

{
  // English announcement containing a Hindi product name: the item phrase is
  // spoken in Hindi instead of forcing an English voice onto Devanagari.
  const order = makeOrder({ items: [{ name: "पनीर बटर मसाला", quantity: 2 }] });
  const segments = buildOrderAnnouncementSegments(order, "INR", "english");
  const itemSegment = segments.find((segment) => segment.text.includes("पनीर बटर मसाला"));
  assert.ok(itemSegment, "Hindi item name preserved");
  assert.equal(itemSegment?.lang, "hi", "Hindi item name gets a Hindi voice");
  assert.ok(itemSegment?.text.startsWith("दो "), "Hindi quantity used with the Hindi name");
  assert.equal(segments[0].lang, "en", "the English sentence stays English");
}

{
  // Pure-English announcements never request a Hindi voice.
  const segments = buildOrderAnnouncementSegments(makeOrder(), "INR", "english");
  assert.ok(segments.every((segment) => segment.lang === "en"), "no Hindi voice for English text");
}

assert.equal(toAnnouncementLanguage("hindi"), "hindi");
assert.equal(toAnnouncementLanguage("hi"), "hindi");
assert.equal(toAnnouncementLanguage("english"), "english");
assert.equal(toAnnouncementLanguage("junk"), "english", "unknown language falls back to English");
assert.equal(normalizeAnnouncementLang("hi"), "hindi");
assert.equal(normalizeAnnouncementLang(undefined), "english");

{
  // Prefixes survive, separators are never read as symbols, digits stay digits.
  const order = makeOrder({ order_code: "ORD-1042", items: [], total: 10, final_total: 10 });
  const text = buildOrderAnnouncement(order, "INR") ?? "";
  assert.ok(text.includes("Order number ORD one zero four two."), "prefix + digits");
  assert.ok(!text.includes("dash"), "hyphen is not announced as a word");
}

{
  const order = makeOrder({ items: [{ name: "<b>Paneer</b> & Rice {special}", quantity: 2 }] });
  const text = buildOrderAnnouncement(order, "INR") ?? "";
  assert.ok(
    text.includes("Two Paneer and Rice special."),
    "markup stripped, ampersand spoken as 'and', symbols dropped"
  );
  assert.ok(text.includes("four hundred fifty rupees"), "total still announced");
}

{
  const order = makeOrder({ items: [{ name: "पनीर बटर मसाला", quantity: 2 }] });
  const text = buildOrderAnnouncement(order, "INR") ?? "";
  assert.ok(text.includes("दो पनीर बटर मसाला"), "non-English item names survive sanitization");
}

{
  const order = makeOrder({ items: [{ name: "X".repeat(300), quantity: 1 }] });
  const text = buildOrderAnnouncement(order, "INR") ?? "";
  assert.ok(text.length < 200, `long item name truncated (got ${text.length} chars)`);
}

{
  const order = makeOrder({ items: [{ name: "Samosa", quantity: 100 }] });
  assert.ok(
    (buildOrderAnnouncement(order, "INR") ?? "").includes("100 Samosa"),
    "large quantities are spoken as digits"
  );
}

assert.ok(estimateSpeechMs("short") >= 8000, "watchdog has a floor");
assert.ok(estimateSpeechMs("word ".repeat(400)) <= 60_000, "watchdog is capped");

// ---------------------------------------------------------------------------
// B. Eligibility — the actual order lifecycle rules
// ---------------------------------------------------------------------------

assert.equal(isEligibleNewOrder(makeOrder()), true, "a brand-new online order is eligible");
assert.equal(isEligibleNewOrder(makeOrder({ status: "preparing" })), false, "update: preparing");
assert.equal(isEligibleNewOrder(makeOrder({ status: "ready" })), false, "update: ready");
assert.equal(isEligibleNewOrder(makeOrder({ status: "delivered" })), false, "historical: delivered");
assert.equal(isEligibleNewOrder(makeOrder({ status: "cancelled" })), false, "historical: cancelled");
assert.equal(isEligibleNewOrder(makeOrder({ status: "rejected" })), false, "historical: rejected");
assert.equal(isEligibleNewOrder(makeOrder({ source: "pos" })), false, "in-store POS orders never alert");
assert.equal(
  isEligibleNewOrder(makeOrder({ payment_method: "online", payment_status: "pending" })),
  false,
  "an unpaid online order must not alert"
);
assert.equal(
  isEligibleNewOrder(makeOrder({ payment_method: "online", payment_status: "paid" })),
  true,
  "an online order alerts once its payment is confirmed"
);
assert.equal(
  isEligibleNewOrder(makeOrder({ payment_method: "cod", payment_status: "pending" })),
  true,
  "a COD order alerts immediately"
);
assert.equal(isEligibleNewOrder(makeOrder({ id: "" })), false, "no id → not processable");
assert.equal(isEligibleNewOrder(null as unknown as OrderAlertOrder), false, "null row");

// ---------------------------------------------------------------------------
// C. Ring mode
// ---------------------------------------------------------------------------

{
  const { engine, speech, ringsPlayed } = createTestEngine("ring");
  assert.equal(engine.processOrder(makeOrder()), true, "new order registers");
  assert.equal(ringsPlayed(), 1, "the chime played once");
  assert.equal(speech.spoken.length, 0, "ring mode never invokes TTS");

  assert.equal(engine.processOrder({ ...makeOrder(), status: "preparing" }), false, "status updates do not re-alert");
  assert.equal(ringsPlayed(), 1, "no second ring for an update");
  assert.equal(engine.dispose(), undefined, "dispose is safe");
}

{
  const { engine, ringsPlayed } = createTestEngine("ring");
  const unpaid = makeOrder({ payment_method: "online", payment_status: "pending" });

  assert.equal(engine.processOrder(unpaid), false, "unpaid online insert is ignored");
  assert.equal(ringsPlayed(), 0, "no ring before the payment is confirmed");
  assert.equal(engine.seenCount(), 0, "ignored rows must not enter the seen-set");

  assert.equal(
    engine.processOrder({ ...unpaid, payment_status: "paid" }),
    true,
    "the paid update is a genuinely new alert"
  );
  assert.equal(ringsPlayed(), 1, "the paid order rings exactly once");

  assert.equal(
    engine.processOrder({ ...unpaid, payment_status: "paid" }),
    false,
    "a duplicate paid update is deduped by id"
  );
  assert.equal(ringsPlayed(), 1, "still exactly one ring");
}

// ---------------------------------------------------------------------------
// D. Voice mode
// ---------------------------------------------------------------------------

{
  const { engine, speech, ringsPlayed } = createTestEngine("ring_voice");
  const order = makeOrder();
  assert.equal(engine.processOrder(order), true, "new order registers");
  assert.equal(ringsPlayed(), 1, "chime in voice mode");
  assert.equal(speech.spoken.length, 1, "announcement queued and started");
  assert.ok(speech.spoken[0].includes(`Order number ${spokenCode(order.order_code)}`), "real order data announced");

  // Duplicate delivery of the same event (same id) — exactly once.
  assert.equal(engine.processOrder(order), false, "duplicate event ignored");
  assert.equal(speech.spoken.length, 1, "no duplicate announcement");
  assert.equal(ringsPlayed(), 1, "no duplicate chime");
}

{
  // Burst of three orders: ring each once, queue announcements in arrival order.
  const { engine, speech, ringsPlayed, timers } = createTestEngine("ring_voice");
  const orders = [makeOrder(), makeOrder(), makeOrder()];
  for (const order of orders) assert.equal(engine.processOrder(order), true, "burst order registered");
  assert.equal(ringsPlayed(), 3, "every burst order rang");
  assert.equal(speech.spoken.length, 1, "one speaks at a time");
  for (const [i, order] of orders.entries()) {
    assert.ok(speech.spoken[i].includes(`Order number ${spokenCode(order.order_code)}`), "arrival order preserved");
    speech.finishNext();
    await timers.advance(0); // the engine defers the next announcement by a tick
  }
  assert.equal(speech.spoken.length, 3, "all three announced, none dropped");
}

{
  // A failing announcement must not block the ones behind it.
  const { engine, speech } = createTestEngine("ring_voice");
  const failing = makeOrder();
  const healthy = makeOrder();
  speech.failNext();
  const p1 = engine.processOrder(failing);
  const p2 = engine.processOrder(healthy);
  assert.equal(p1, true);
  assert.equal(p2, true);
  assert.ok(
    speech.spoken.some((text) => text.includes(`Order number ${spokenCode(healthy.order_code)}`)),
    "next announcement still runs"
  );
}

{
  // A stuck speech engine (no callback, ever) cannot block the queue forever.
  const { engine, speech, timers } = createTestEngine("ring_voice");
  const stuck = makeOrder();
  engine.processOrder(stuck);
  assert.equal(speech.spoken.length, 1);
  await timers.advance(120_000); // past the watchdog cap
  assert.equal(engine.isSpeaking(), false, "watchdog released the stuck announcement");

  const next = makeOrder();
  engine.processOrder(next);
  assert.equal(speech.spoken.length, 2, "queue continued after the watchdog");
  assert.ok(speech.spoken[1].includes(`Order number ${spokenCode(next.order_code)}`));
}

{
  // Mode switching while orders are arriving.
  const { engine, speech, ringsPlayed, timers } = createTestEngine("ring_voice");
  const first = makeOrder();
  const second = makeOrder();
  engine.processOrder(first);
  engine.processOrder(second); // one speaking, one queued

  engine.setMode("ring"); // voice off mid-announcement
  assert.equal(speech.cancelledCount() >= 1, true, "current speech cancelled");
  assert.equal(engine.pendingCount(), 0, "pending announcements cleared");
  assert.equal(engine.seenCount(), 2, "seen ids kept — nothing replays");

  const third = makeOrder();
  assert.equal(engine.processOrder(third), true, "future orders still register");
  assert.equal(ringsPlayed(), 3, "future orders ring");
  assert.equal(speech.spoken.length, 1, "no voice for ring-mode orders");

  engine.setMode("ring_voice");
  assert.equal(speech.spoken.length, 1, "old orders are NOT replayed on switching back");
  const fourth = makeOrder();
  engine.processOrder(fourth);
  assert.equal(speech.spoken.length, 2, "subsequent orders use voice");
  assert.ok(speech.spoken[1]?.includes(`Order number ${spokenCode(fourth.order_code)}`), "the new order's details are announced");
  void timers;
}

{
  // Real announcements use the SAME language-aware system as the demo: the
  // saved workspace language selects the sentence and the voice.
  const { engine, speech, timers } = createTestEngine("ring_voice");
  engine.setLanguage("hindi");
  const order = makeOrder({
    order_code: "1042",
    items: [{ name: "Butter Naan", quantity: 2 }],
    total: 450,
    final_total: 450,
  });
  assert.equal(engine.processOrder(order), true, "Hindi order registers");
  assert.equal(speech.calls[0].primaryLang, "hi", "Hindi is the primary voice language");
  assert.ok(speech.spoken[0].includes("नया ऑर्डर आया है।"), "real order announced in Hindi");
  assert.ok(speech.spoken[0].includes("चार सौ पचास रुपये"), "real order total in Hindi words");
  assert.ok(!speech.spoken[0].includes("New order received."), "no English sentence in Hindi mode");
  speech.finishNext();
  await timers.advance(0);
  assert.equal(engine.isSpeaking(), false, "queue settled normally");
  engine.dispose();
}

{
  // Backlog cap: a very large burst registers every order but bounds the queue.
  const warnings: string[] = [];
  const timers = createManualTimers();
  const speech = createFakeSpeech(true);
  const engine = createOrderAlertsEngine({
    sound: { play: () => {} },
    speech,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    warn: (m) => warnings.push(m),
  });
  engine.setMode("ring_voice");
  for (let i = 0; i < 30; i += 1) assert.equal(engine.processOrder(makeOrder()), true, "every order registered");
  assert.equal(engine.pendingCount(), 20, "queue is bounded");
  assert.ok(warnings.length > 0, "drops are warned about, never silent");
  engine.dispose();
}

{
  // The seen-set is bounded so memory cannot grow without limit.
  const { engine } = createTestEngine("ring");
  for (let i = 0; i < 600; i += 1) engine.processOrder(makeOrder());
  assert.equal(engine.seenCount(), 500, "seen-set bound enforced");
}

// ---------------------------------------------------------------------------
// E. Mode value coercion
// ---------------------------------------------------------------------------

assert.equal(toOrderNotificationMode("ring_voice"), "ring_voice");
assert.equal(toOrderNotificationMode("ring"), "ring");
assert.equal(toOrderNotificationMode(undefined), "ring", "default for existing users");
assert.equal(toOrderNotificationMode("bogus"), "ring", "unknown stored value falls back");

// ---------------------------------------------------------------------------
// F. Demo player — previews that touch nothing real
// ---------------------------------------------------------------------------

function createDemoHarness() {
  const timers = createManualTimers();
  const speech = createFakeSpeech(true);
  let plays = 0;
  let stops = 0;
  const demo = createDemoPlayer({
    sound: {
      play: () => void (plays += 1),
      stop: () => void (stops += 1),
    },
    speech,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
  });
  const states: Array<DemoKind | null> = [];
  demo.subscribe((playing) => states.push(playing));
  return {
    demo,
    speech,
    timers,
    playCount: () => plays,
    stopCount: () => stops,
    states,
  };
}

{
  // Demo announcement content: the same formatter, demonstrating everything.
  const inr = buildDemoAnnouncement("INR") ?? "";
  assert.ok(inr.includes("Order number one zero four two"), "demo announces the sample order number");
  assert.ok(inr.includes("Two Butter Naan and one Paneer Butter Masala."), "item names with quantities");
  assert.ok(inr.includes("four hundred fifty rupees"), "demo announces the total in words");
  assert.ok(
    (buildDemoAnnouncement("USD") ?? "").includes("four hundred fifty dollars"),
    "demo currency respected"
  );
  assert.ok(
    (buildDemoAnnouncement("   ") ?? "").includes("rupees"),
    "blank currency falls back to INR"
  );
  assert.equal(DEMO_SAMPLE_ORDER.id, "demo-sample-order", "demo id is namespaced away from real ids");

  // Hindi demo — natural Indian Hindi in Devanagari.
  const hindi = buildDemoAnnouncement("INR", "hindi") ?? "";
  assert.ok(hindi.includes("नया ऑर्डर आया है।"), "Hindi opening line");
  assert.ok(hindi.includes("ऑर्डर नंबर एक शून्य चार दो।"), "Hindi order-number clause");
  assert.ok(hindi.includes("दो Butter Naan"), "Hindi quantity word 'दो'");
  assert.ok(hindi.includes("और एक Paneer Butter Masala."), "Hindi connector 'और'");
  assert.ok(hindi.includes("कुल रकम चार सौ पचास रुपये।"), "Hindi total in words");
  assert.ok(!hindi.includes("rupees"), "no English 'rupees' leaks into the Hindi demo");
  assert.ok(
    (buildDemoAnnouncement("USD", "hindi") ?? "").includes("चार सौ पचास डॉलर"),
    "USD is named in Hindi too"
  );
}

{
  // Ring demo: the exact chime, never any speech; auto-ends after the chime.
  const { demo, speech, timers, playCount, states } = createDemoHarness();
  assert.equal(demo.play("ring", { currency: "INR" }), true, "ring demo starts");
  assert.equal(playCount(), 1, "chime played for the demo");
  assert.equal(speech.spoken.length, 0, "ring demo never invokes TTS");
  assert.equal(demo.playingKind(), "ring");
  await timers.advance(800); // past the chime gap
  assert.equal(demo.playingKind(), null, "ring demo ends by itself");
  assert.equal(speech.spoken.length, 0, "still no speech");
  assert.equal(states[states.length - 1], null, "subscribers see the return to idle");
}

{
  // Voice demo: chime FIRST, then speech after the gap, with the sample text.
  const { demo, speech, timers, playCount } = createDemoHarness();
  demo.play("ring_voice", { currency: "INR" });
  assert.equal(playCount(), 1, "chime plays before the announcement");
  assert.equal(speech.spoken.length, 0, "speech waits for the chime");
  await timers.advance(800);
  assert.equal(speech.spoken.length, 1, "sample announcement spoken after the chime");
  assert.ok(speech.spoken[0].includes("Order number one zero four two"), "spoken order number");
  assert.ok(speech.spoken[0].includes("four hundred fifty rupees"), "spoken total");
  assert.equal(speech.calls[0].primaryLang, "en", "English demo declares English as its language");
  assert.equal(demo.playingKind(), "ring_voice", "still playing while speech runs");
  speech.finishNext(); // speech completes naturally
  await timers.advance(0);
  assert.equal(demo.playingKind(), null, "voice demo ends when speech ends");
}

{
  // The demo language flows through play(): Hindi uses Devanagari + Hindi voice.
  const { demo, speech, timers } = createDemoHarness();
  demo.play("ring_voice", { currency: "INR", lang: "hindi" });
  await timers.advance(800);
  assert.ok(speech.spoken[0].includes("नया ऑर्डर आया है।"), "Hindi demo announced in Hindi");
  assert.ok(speech.spoken[0].includes("चार सौ पचास रुपये"), "Hindi demo total in rupaye");
  assert.equal(speech.calls[0].primaryLang, "hi", "Hindi demo declares Hindi as its language");
  assert.deepEqual(
    speech.calls[0].segments.map((segment) => segment.lang),
    ["hi", "en", "hi", "en", "hi"],
    "Hindi sentences and Latin product names are separate voice segments"
  );
  demo.stop();

  // Unknown language values are coerced to English, never invented.
  demo.play("ring_voice", { currency: "INR", lang: "klingon" as never });
  await timers.advance(800);
  assert.ok(speech.spoken[1].includes("New order received."), "unknown lang falls back to English");
  assert.equal(speech.calls[1].primaryLang, "en");
}

{
  // A missing Hindi voice is reported, never silently replaced by English.
  const timers = createManualTimers();
  const notices: Array<string | null> = [];
  const demo = createDemoPlayer({
    sound: { play: () => {}, stop: () => {} },
    speech: {
      supported: () => true,
      speak: (_text, onDone) => onDone(),
      speakSegments: (_segments, onDone) => onDone(new SpeechVoiceUnavailableError("hi")),
      cancel: () => {},
    },
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
  });
  demo.subscribeNotice((notice) => notices.push(notice));
  demo.play("ring_voice", { currency: "INR", lang: "hindi" });
  await timers.advance(800);
  assert.equal(demo.playingKind(), null, "demo returns to idle instead of speaking wrongly");
  assert.ok(
    notices.some((notice) => notice?.includes("Hindi voice is not installed")),
    "the owner is told a Hindi voice is unavailable"
  );
  assert.equal(demo.lastNotice()?.includes("Hindi voice is not installed"), true);
  demo.dispose();
}

{
  // Stop Demo cancels BOTH the chime and any active speech.
  const { demo, speech, timers, playCount, stopCount } = createDemoHarness();
  demo.play("ring_voice", { currency: "INR" });
  demo.stop(); // stop during the chime phase
  assert.equal(stopCount(), 1, "chime stopped");
  assert.equal(demo.playingKind(), null);
  await timers.advance(2000); // the cancelled phase timer must never speak
  assert.equal(speech.spoken.length, 0, "no speech after a stopped demo");
  assert.equal(playCount(), 1, "chime played exactly once");

  demo.play("ring_voice", { currency: "INR" });
  await timers.advance(800);
  demo.stop(); // stop mid-speech
  assert.ok(speech.cancelledCount() >= 1, "active speech cancelled");
  assert.equal(demo.playingKind(), null);
  demo.stop(); // idempotent
  assert.equal(stopCount(), 2, "stop is safe when idle");
}

{
  // Starting one demo cancels the other; repeated clicks never overlap.
  const { demo, speech, timers, playCount, stopCount } = createDemoHarness();
  assert.equal(demo.play("ring", { currency: "INR" }), true);
  assert.equal(demo.play("ring_voice", { currency: "INR" }), true, "starting the other demo is allowed");
  assert.equal(stopCount(), 1, "the first demo was stopped");
  assert.equal(playCount(), 2, "each demo plays its own chime once");
  assert.equal(demo.playingKind(), "ring_voice");
  assert.equal(demo.play("ring_voice", { currency: "INR" }), false, "repeated click is ignored — no overlap");
  assert.equal(playCount(), 2, "no second chime for the ignored click");
  await timers.advance(800);
  assert.equal(speech.spoken.length, 1, "exactly one announcement runs");
}

{
  // Demos never pollute the real engine: separate queue, seen-set, speech.
  const { demo, timers } = createDemoHarness();
  const { engine, speech: realSpeech } = createTestEngine("ring_voice");

  demo.play("ring_voice", { currency: "INR" });
  await timers.advance(800);
  assert.equal(engine.seenCount(), 0, "demo never marks anything seen");
  assert.equal(engine.pendingCount(), 0, "demo never enters the real queue");
  assert.equal(realSpeech.spoken.length, 0, "demo speech never goes through the real engine");

  // Real order arriving during a demo — provider policy: stop demo, then
  // process the real order normally; it is announced exactly once.
  const realOrder = makeOrder();
  demo.stop();
  assert.equal(engine.processOrder(realOrder), true, "real order still processes");
  assert.equal(engine.processOrder(realOrder), false, "and only once (dedup intact)");
  assert.equal(realSpeech.spoken.length, 1, "real announcement queued exactly once");
  assert.ok(realSpeech.spoken[0].includes(`Order number ${spokenCode(realOrder.order_code)}`));

  demo.dispose();
}

{
  // Watchdog: a speech engine that never calls back cannot leave the demo stuck.
  const timers = createManualTimers();
  const demo = createDemoPlayer({
    sound: { play: () => {}, stop: () => {} },
    speech: {
      supported: () => true,
      speak: () => {}, // never calls onDone
      cancel: () => {},
    },
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
  });
  demo.play("ring_voice", { currency: "INR" });
  await timers.advance(1_000); // chime gap elapses; watchdog armed (~12 s out)
  await timers.advance(120_000); // past the watchdog cap
  assert.equal(demo.playingKind(), null, "watchdog released the stuck demo");
  demo.dispose();
}

{
  // dispose() stops playback and detaches listeners.
  const { demo, stopCount, states } = createDemoHarness();
  demo.play("ring", { currency: "INR" });
  demo.dispose();
  assert.equal(stopCount(), 1, "dispose stops audio");
  assert.equal(demo.playingKind(), null);
  assert.equal(demo.play("ring", { currency: "INR" }), true, "play after dispose still safe");
  assert.equal(states.filter((s) => s === null).length >= 1, true, "listeners were notified");
}

// ---------------------------------------------------------------------------
// G. Language-aware voice selection (Web Speech API)
// ---------------------------------------------------------------------------

function voice(name: string, lang: string): SpeechSynthesisVoice {
  return { name, lang, default: false, localService: true, voiceURI: name } as SpeechSynthesisVoice;
}

class FakeUtterance {
  text: string;
  lang = "";
  voice: SpeechSynthesisVoice | null = null;
  rate = 1;
  pitch = 1;
  volume = 1;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function createFakeSynth(initialVoices: SpeechSynthesisVoice[] = []) {
  const listeners = new Set<() => void>();
  const spoken: FakeUtterance[] = [];
  let cancelled = 0;
  const synth = {
    voices: initialVoices,
    spoken,
    cancelledCount: () => cancelled,
    listenerCount: () => listeners.size,
    getVoices: () => synth.voices,
    speak: (utterance: FakeUtterance) => {
      synth.spoken.push(utterance);
    },
    cancel: () => {
      cancelled += 1;
    },
    addEventListener: (type: string, handler: () => void) => {
      if (type === "voiceschanged") listeners.add(handler);
    },
    removeEventListener: (type: string, handler: () => void) => {
      if (type === "voiceschanged") listeners.delete(handler);
    },
    setVoices(next: SpeechSynthesisVoice[]) {
      synth.voices = next;
      for (const handler of [...listeners]) handler();
    },
  };
  return synth;
}

function withFakeBrowser(synth: ReturnType<typeof createFakeSynth>): () => void {
  const globals = globalThis as unknown as Record<string, unknown>;
  const previousWindow = globals.window;
  const previousUtterance = globals.SpeechSynthesisUtterance;
  globals.window = { speechSynthesis: synth, setTimeout, clearTimeout };
  globals.SpeechSynthesisUtterance = FakeUtterance;
  return () => {
    globals.window = previousWindow;
    globals.SpeechSynthesisUtterance = previousUtterance;
  };
}

{
  // Voice preference when several voices are installed.
  const voices = [
    voice("Daniel", "en-GB"),
    voice("Lekha", "hi-IN"),
    voice("Samantha", "en-US"),
    voice("Kalpana", "hi-IN"),
  ];
  assert.equal(pickVoiceFor(voices, "en")?.name, "Samantha", "American English preferred");
  assert.equal(pickVoiceFor(voices, "hi")?.name, "Lekha", "Indian Hindi preferred");
  assert.equal(pickVoiceFor([voice("Daniel", "en-GB")], "en")?.name, "Daniel", "any English voice before none");
  assert.equal(pickVoiceFor([voice("Samantha", "en-US")], "hi"), null, "no English fallback for Hindi");
  assert.equal(pickVoiceFor([voice("Lekha", "hi-IN")], "en"), null, "no Hindi fallback for English");
  assert.equal(pickVoiceFor([], "en"), null, "empty voice list");
}

{
  // Honest availability report (used by the Settings hint).
  const synth = createFakeSynth([voice("Samantha", "en-US")]);
  const restore = withFakeBrowser(synth);
  try {
    const support = getSpeechVoiceSupport();
    assert.equal(support.supported, true);
    assert.equal(support.ready, true);
    assert.equal(support.english, true);
    assert.equal(support.hindi, false, "a missing Hindi voice is reported, not hidden");
  } finally {
    restore();
  }
}

{
  // Voices load asynchronously: wait for the list, then use the right voice.
  const synth = createFakeSynth([]);
  const restore = withFakeBrowser(synth);
  try {
    const engine = createWebSpeechEngine();
    const results: unknown[] = [];
    engine.speakSegments?.(
      [{ text: "नमस्ते", lang: "hi" }],
      (error) => results.push(error),
      { primaryLang: "hi" }
    );
    assert.equal(synth.spoken.length, 0, "waits for voices instead of guessing");
    synth.setVoices([voice("Samantha", "en-US"), voice("Lekha", "hi-IN")]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(synth.spoken.length, 1, "speaks after the asynchronous load");
    assert.equal(synth.spoken[0].lang, "hi-IN", "utterance language is Hindi");
    assert.equal(synth.spoken[0].voice?.name, "Lekha", "Hindi voice selected");
    assert.equal(synth.listenerCount(), 0, "temporary voice listener removed");
    synth.spoken[0].onend?.();
    assert.equal(results.length, 1, "onDone exactly once");
    assert.equal(results[0], undefined, "no error on success");
  } finally {
    restore();
  }
}

{
  // No Hindi voice: fail clearly, never read Hindi with an American voice.
  const synth = createFakeSynth([voice("Samantha", "en-US")]);
  const restore = withFakeBrowser(synth);
  try {
    const engine = createWebSpeechEngine();
    let failure: unknown;
    engine.speakSegments?.(
      [{ text: "नया ऑर्डर आया है।", lang: "hi" }],
      (error) => {
        failure = error;
      },
      { primaryLang: "hi" }
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(synth.spoken.length, 0, "nothing spoken with the wrong voice");
    assert.ok(failure instanceof SpeechVoiceUnavailableError, "reported as an unavailable voice");
    assert.equal((failure as SpeechVoiceUnavailableError).lang, "hi");
  } finally {
    restore();
  }
}

{
  // No English voice: the English announcement fails rather than using Hindi.
  const synth = createFakeSynth([voice("Lekha", "hi-IN")]);
  const restore = withFakeBrowser(synth);
  try {
    const engine = createWebSpeechEngine();
    let failure: unknown;
    engine.speakSegments?.(
      [{ text: "New order received.", lang: "en" }],
      (error) => {
        failure = error;
      },
      { primaryLang: "en" }
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(synth.spoken.length, 0, "nothing spoken with the wrong voice");
    assert.ok(failure instanceof SpeechVoiceUnavailableError, "reported as an unavailable voice");
    assert.equal((failure as SpeechVoiceUnavailableError).lang, "en");
  } finally {
    restore();
  }
}

{
  // Mixed-language segments: sequential, each with its own voice, no overlap.
  const synth = createFakeSynth([voice("Samantha", "en-US")]); // deliberately no Hindi voice
  const restore = withFakeBrowser(synth);
  try {
    const engine = createWebSpeechEngine();
    let finished = 0;
    engine.speakSegments?.(
      [
        { text: "New order received.", lang: "en" },
        { text: "दो पनीर", lang: "hi" },
      ],
      () => {
        finished += 1;
      },
      { primaryLang: "en" }
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(synth.spoken.length, 1, "one utterance at a time");
    assert.equal(synth.spoken[0].lang, "en-US");
    synth.spoken[0].onend?.();
    assert.equal(synth.spoken.length, 2, "next segment starts only after the first ends");
    assert.equal(synth.spoken[1].lang, "hi-IN", "secondary segment keeps its own language");
    assert.equal(finished, 0, "not finished while a segment is still speaking");
    synth.spoken[1].onend?.();
    assert.equal(finished, 1, "completion reported exactly once");
  } finally {
    restore();
  }
}

{
  // Cancel stops the current utterance and prevents any queued segment.
  const synth = createFakeSynth([voice("Samantha", "en-US"), voice("Lekha", "hi-IN")]);
  const restore = withFakeBrowser(synth);
  try {
    const engine = createWebSpeechEngine();
    let finished = 0;
    engine.speakSegments?.(
      [
        { text: "New order received.", lang: "en" },
        { text: "कुल रकम", lang: "hi" },
      ],
      () => {
        finished += 1;
      },
      { primaryLang: "en" }
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(synth.spoken.length, 1, "first segment started");
    engine.cancel();
    assert.equal(synth.cancelledCount() >= 1, true, "current utterance cancelled");
    assert.equal(finished, 1, "stop settles the run once");
    synth.spoken[0].onend?.(); // a late callback from the cancelled utterance
    assert.equal(synth.spoken.length, 1, "no queued segment starts after cancel");
  } finally {
    restore();
  }
}

{
  // A demo never interrupts a real announcement that is already speaking.
  const timers = createManualTimers();
  let cancelled = 0;
  const notices: Array<string | null> = [];
  const demo = createDemoPlayer({
    sound: { play: () => {}, stop: () => {} },
    speech: {
      supported: () => true,
      speak: () => {},
      isBusy: () => true,
      cancel: () => {
        cancelled += 1;
      },
    },
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
  });
  demo.subscribeNotice((notice) => notices.push(notice));
  assert.equal(
    demo.play("ring_voice", { currency: "INR" }),
    false,
    "demo refuses while a real announcement speaks"
  );
  assert.equal(demo.playingKind(), null, "nothing is marked as playing");
  assert.equal(cancelled, 0, "the real speech was not cancelled");
  assert.ok(
    notices.some((notice) => notice?.includes("order announcement is playing")),
    "the owner is told why the demo did not start"
  );
  demo.dispose();
}

{
  // Two wrappers (real engine + demo) share one page-global speech queue:
  // stopping the preview must never cancel the real announcement.
  const synth = createFakeSynth([voice("Samantha", "en-US")]);
  const restore = withFakeBrowser(synth);
  try {
    const real = createWebSpeechEngine();
    const preview = createWebSpeechEngine();
    let realDone = 0;
    real.speakSegments?.(
      [{ text: "New order received.", lang: "en" }],
      () => {
        realDone += 1;
      },
      { primaryLang: "en" }
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(synth.spoken.length, 1, "real announcement speaking");

    let previewError: unknown;
    preview.speakSegments?.(
      [{ text: "Demo", lang: "en" }],
      (error) => {
        previewError = error;
      },
      { primaryLang: "en" }
    );
    assert.ok(previewError instanceof Error, "a preview refuses to stack on real speech");

    const cancelledBefore = synth.cancelledCount();
    preview.cancel();
    assert.equal(synth.cancelledCount(), cancelledBefore, "preview cancel leaves real speech alone");
    assert.equal(realDone, 0, "real announcement is still running");

    synth.spoken[0].onend?.();
    assert.equal(realDone, 1, "real announcement completes normally");
  } finally {
    restore();
  }
}

{
  // A real order arriving MID-DEMO takes the shared queue over: the preview
  // stops (and says why), none of its queued segments resume, and the real
  // announcement is never dropped.
  const synth = createFakeSynth([voice("Samantha", "en-US")]);
  const restore = withFakeBrowser(synth);
  try {
    const real = createWebSpeechEngine({ priority: SPEECH_PRIORITY_REAL });
    const preview = createWebSpeechEngine();
    let previewError: unknown;
    preview.speakSegments?.(
      [
        { text: "Demo part one.", lang: "en" },
        { text: "Demo part two.", lang: "en" },
      ],
      (error) => {
        previewError = error;
      },
      { primaryLang: "en" }
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(synth.spoken.length, 1, "preview speaking");
    assert.equal(synth.spoken[0].text, "Demo part one.");

    let realDone = 0;
    real.speakSegments?.(
      [{ text: "New order received.", lang: "en" }],
      () => {
        realDone += 1;
      },
      { primaryLang: "en" }
    );
    assert.equal(real.isBusy?.(), true, "the real announcement owns speech immediately");
    assert.ok(
      previewError instanceof Error && previewError.message.includes("voice demo stopped"),
      "the preview is told a real announcement took over"
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(synth.spoken.length, 2, "real announcement started");
    assert.equal(synth.spoken[1].text, "New order received.");

    synth.spoken[0].onend?.(); // late callback from the preempted preview
    assert.equal(synth.spoken.length, 2, "no preview segment resumes after preemption");
    assert.equal(realDone, 0, "real announcement still speaking");

    synth.spoken[1].onend?.();
    assert.equal(realDone, 1, "real announcement completes normally");
    assert.equal(real.isBusy?.(), false, "speech queue released");
  } finally {
    restore();
  }
}

console.log("order-alerts.test.ts: all assertions passed");

