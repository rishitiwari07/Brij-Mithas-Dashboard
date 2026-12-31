/**
 * Announcement formatter — turns a real order row into readable, pronounceable
 * text for text-to-speech, in English or in natural Indian Hindi (Devanagari).
 *
 * Pure functions only: no DOM, no network, no AI service.
 *
 * Rules encoded here (matching the dashboard's existing business rules):
 *   - the customer-facing number is `order_code` (rendered as #CODE in OrderCard);
 *   - the displayed amount is `final_total` (falling back to `total`), exactly
 *     what OrderCard shows — never recalculated from item prices;
 *   - customer names, phones, addresses and payment details are never spoken.
 *
 * Language handling:
 *   - English output is natural American English, numbers spoken as words;
 *   - Hindi output is natural Indian Hindi written in Devanagari, with Hindi
 *     number words (चार सौ पचास रुपये), not a word-by-word translation;
 *   - menu item names keep whichever script the restaurant typed them in, and
 *     each item is tagged with the language its TTS voice should use. The
 *     caller speaks the segments in order with the matching voice, so a Latin
 *     product name inside a Hindi sentence is not read by a Hindi voice (and
 *     vice versa) while the sentence around it stays in its own language.
 *
 * The segment list is also the reason nothing can overlap: segments are a
 * sequential plan, not a set of simultaneous utterances.
 */
import type { OrderAlertOrder } from "./types.ts";

/**
 * Announcement languages.
 * - "english": natural American English
 * - "hindi": natural Indian Hindi in Devanagari
 */
export type AnnouncementLanguage = "english" | "hindi";

/** Language tag for one spoken segment ("en" = English voice, "hi" = Hindi). */
export type SpeechSegmentLang = "en" | "hi";

export interface AnnouncementSegment {
  text: string;
  lang: SpeechSegmentLang;
}

const DEFAULT_LANGUAGE: AnnouncementLanguage = "english";

/**
 * Coerce any stored/typed value to a supported language. "hindi"/"hi" mean
 * Hindi; everything else (including the old preview-only "hinglish" value,
 * which was never persisted) falls back to English.
 */
export function toAnnouncementLanguage(value: unknown): AnnouncementLanguage {
  if (value === "hindi" || value === "hi") return "hindi";
  return DEFAULT_LANGUAGE;
}

export function normalizeAnnouncementLang(
  lang?: AnnouncementLanguage | string | null
): AnnouncementLanguage {
  return lang === "hindi" || lang === "hi" ? "hindi" : "english";
}

/** Line items beyond this are summarised instead of read out one by one. */
const MAX_ITEMS_SPOKEN = 10;

/** Quantities up to this are spoken as words; above, as digits. */
const MAX_WORD_QUANTITY = 12;

const DEVANAGARI_RE = /[\u0900-\u097F]/;

/** True when the text contains Devanagari — i.e. is written in Hindi. */
export function containsDevanagari(text: string): boolean {
  return DEVANAGARI_RE.test(text);
}

const QUANTITY_WORDS_EN = [
  "zero", "one", "two", "three", "four", "five", "six", "seven",
  "eight", "nine", "ten", "eleven", "twelve",
];

const QUANTITY_WORDS_HI = [
  "शून्य", "एक", "दो", "तीन", "चार", "पांच", "छह", "सात",
  "आठ", "नौ", "दस", "ग्यारह", "बारह",
];

/** Hindi counting words 0–99 (irregular forms, as actually spoken). */
const HINDI_NUMBERS = [
  "शून्य", "एक", "दो", "तीन", "चार", "पांच", "छह", "सात", "आठ", "नौ",
  "दस", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस",
  "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस",
  "तीस", "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस",
  "चालीस", "इकतालीस", "बयालीस", "तैंतालीस", "चवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास",
  "पचास", "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ",
  "साठ", "इकसठ", "बासठ", "तिरसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर",
  "सत्तर", "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उन्नासी",
  "अस्सी", "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अट्ठासी", "नवासी",
  "नब्बे", "इक्यानबे", "बानबे", "तिरानबे", "चौरानबे", "पंचानबे", "छियानबे", "सत्तानबे", "अट्ठानबे", "निन्यानबे",
];

const HINDI_SCALES: Array<[number, string]> = [
  [10_000_000, "करोड़"],
  [100_000, "लाख"],
  [1_000, "हज़ार"],
];

const ENGLISH_ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen",
];

const ENGLISH_TENS = [
  "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
];

/** Spoken digits — an order code is read digit by digit, never as a quantity. */
const DIGIT_WORDS: Record<SpeechSegmentLang, string[]> = {
  en: ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"],
  hi: ["शून्य", "एक", "दो", "तीन", "चार", "पांच", "छह", "सात", "आठ", "नौ"],
};

/** Natural Hindi words for a whole number (0 … 99,99,99,999). */
export function formatHindiInteger(value: number): string {
  const n = Math.floor(Math.abs(value));
  if (n < 100) return HINDI_NUMBERS[n];
  if (n < 1_000) {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    return `${HINDI_NUMBERS[hundreds]} सौ${rest ? ` ${HINDI_NUMBERS[rest]}` : ""}`;
  }
  for (const [scale, name] of HINDI_SCALES) {
    if (n >= scale) {
      const count = Math.floor(n / scale);
      const rest = n % scale;
      return `${formatHindiInteger(count)} ${name}${rest ? ` ${formatHindiInteger(rest)}` : ""}`;
    }
  }
  return HINDI_NUMBERS[n] ?? String(n);
}

/** Natural English (US) words for a whole number (0 … 999,999,999). */
export function formatEnglishInteger(value: number): string {
  const n = Math.floor(Math.abs(value));
  if (n < 20) return ENGLISH_ONES[n];
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rest = n % 10;
    return rest ? `${ENGLISH_TENS[tens]}-${ENGLISH_ONES[rest]}` : ENGLISH_TENS[tens];
  }
  if (n < 1_000) {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    return `${ENGLISH_ONES[hundreds]} hundred${rest ? ` ${formatEnglishInteger(rest)}` : ""}`;
  }
  if (n < 1_000_000) {
    const thousands = Math.floor(n / 1_000);
    const rest = n % 1_000;
    return `${formatEnglishInteger(thousands)} thousand${rest ? ` ${formatEnglishInteger(rest)}` : ""}`;
  }
  const millions = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  return `${formatEnglishInteger(millions)} million${rest ? ` ${formatEnglishInteger(rest)}` : ""}`;
}

interface CurrencyWords {
  name: string;
  hindiName: string;
  minor?: string;
  hindiMinor?: string;
  /** Minor units per major unit (100 paise, 100 cents, 100 fils). */
  minorPerMajor: number;
}

const CURRENCIES: Record<string, CurrencyWords> = {
  INR: { name: "rupees", hindiName: "रुपये", minor: "paise", hindiMinor: "पैसे", minorPerMajor: 100 },
  USD: { name: "dollars", hindiName: "डॉलर", minor: "cents", hindiMinor: "सेंट", minorPerMajor: 100 },
  AED: { name: "dirhams", hindiName: "दिरहम", minor: "fils", hindiMinor: "फिल्स", minorPerMajor: 100 },
};

/**
 * Strip anything a speech engine would read badly: markup, braces, control
 * characters, decorative symbols. Keeps letters (all scripts), digits and
 * friendly punctuation so non-English menu names survive intact.
 */
function sanitizeSpokenText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    // Any embedded tag is dropped entirely — never read as text.
    .replace(/<[^>]*>/g, " ")
    .replace(/[&]/g, " and ")
    // Characters that make TTS stumble or read out noise. \p{M} keeps combining
    // marks such as Devanagari matras, so Hindi names survive intact.
    .replace(/[^\p{L}\p{M}\p{N}\s.,'%()।-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen).trim() : cleaned;
}

/** The amount the dashboard already shows for this order, or null. */
function displayTotal(order: OrderAlertOrder): number | null {
  for (const value of [order.final_total, order.total]) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

/**
 * Spoken amount in the requested language. Minor units are only mentioned when
 * they are actually present — "450 rupees", never "450 rupees and 0 paise".
 */
export function formatSpokenAmount(
  amount: number,
  currency: string,
  lang: AnnouncementLanguage = DEFAULT_LANGUAGE
): string {
  const language = normalizeAnnouncementLang(lang);
  const meta: CurrencyWords | undefined = CURRENCIES[currency];
  const rounded = Math.round(amount * 100) / 100;
  const sign = rounded < 0 ? (language === "hindi" ? "माइनस " : "minus ") : "";
  const abs = Math.abs(rounded);

  if (!meta) {
    // Unknown currency: speak the amount + ISO code — unambiguous, never invented.
    const code = sanitizeSpokenText(currency, 8);
    const words = language === "hindi" ? formatHindiInteger(abs) : formatEnglishInteger(abs);
    return `${sign}${words}${code ? ` ${code}` : ""}`.trim();
  }

  const major = Math.floor(abs);
  const minor = Math.round((abs - major) * meta.minorPerMajor);

  if (language === "hindi") {
    const majorText = `${formatHindiInteger(major)} ${meta.hindiName}`;
    const minorText = minor > 0 ? ` और ${formatHindiInteger(minor)} ${meta.hindiMinor ?? meta.minor}` : "";
    return `${sign}${majorText}${minorText}`;
  }

  const majorText = `${formatEnglishInteger(major)} ${meta.name}`;
  const minorText = minor > 0 ? ` and ${formatEnglishInteger(minor)} ${meta.minor}` : "";
  return `${sign}${majorText}${minorText}`;
}

function quantityWord(quantity: number, lang: AnnouncementLanguage): string {
  if (quantity >= 1 && quantity <= MAX_WORD_QUANTITY) {
    return lang === "hindi" ? QUANTITY_WORDS_HI[quantity] : QUANTITY_WORDS_EN[quantity];
  }
  return String(quantity);
}

/**
 * Order codes are spoken digit by digit ("one zero four two", "एक शून्य चार
 * दो") so a code is never mistaken for a quantity. Letters in a prefix such as
 * "ORD1042" are preserved as words; separators are never read as symbols.
 */
function spokenOrderNumber(order: OrderAlertOrder, lang: AnnouncementLanguage): string | null {
  const code = sanitizeSpokenText(order.order_code, 24)
    // Anything that is not a letter or digit becomes a word boundary, so a
    // hyphen or slash is never announced as "dash"/"slash".
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!code) return null;
  const digitLang: SpeechSegmentLang = lang === "hindi" ? "hi" : "en";
  return code.replace(/\d/g, (digit) => ` ${DIGIT_WORDS[digitLang][Number(digit)]} `).replace(/\s+/g, " ").trim();
}

/** Which voice should read this item name: Devanagari → Hindi, else English. */
function nameLang(name: string): SpeechSegmentLang {
  return containsDevanagari(name) ? "hi" : "en";
}

const HINDI_JOINER = " और ";
const ENGLISH_LAST_JOINER = ", and ";
const ENGLISH_SHORT_LAST_JOINER = " and ";
const ENGLISH_JOINER = ", ";

function appendToLast(segments: AnnouncementSegment[], suffix: string): void {
  if (segments.length === 0) return;
  segments[segments.length - 1].text += suffix;
}

/**
 * Merge adjacent segments that use the same voice — fewer utterance boundaries,
 * identical speech, still strictly sequential.
 */
function mergeSegments(segments: AnnouncementSegment[]): AnnouncementSegment[] {
  const merged: AnnouncementSegment[] = [];
  for (const segment of segments) {
    const text = segment.text.trim();
    if (!text) continue;
    const last = merged[merged.length - 1];
    if (last && last.lang === segment.lang) {
      // Punctuation glues on directly ("Naan, and …"), words get a space.
      const glue = /^[,.;:!?।]/.test(text) ? "" : " ";
      last.text = `${last.text}${glue}${text}`;
    } else {
      merged.push({ text, lang: segment.lang });
    }
  }
  return merged;
}

interface ValidItem {
  name: string;
  quantity: number;
  lang: SpeechSegmentLang;
}

/**
 * Build the announcement as language-tagged segments. Empty when there is
 * nothing meaningful to say (no order number, no items and no total) — the
 * caller then rings only.
 *
 * Hindi grammar is generated, not translated: "नया ऑर्डर आया है। ऑर्डर नंबर …
 * दो बटर नान और एक पनीर बटर मसाला। कुल रकम चार सौ पचास रुपये।"
 */
export function buildOrderAnnouncementSegments(
  order: OrderAlertOrder,
  currency: string = "INR",
  lang: AnnouncementLanguage = DEFAULT_LANGUAGE
): AnnouncementSegment[] {
  if (!order || typeof order !== "object") return [];
  const language = normalizeAnnouncementLang(lang);
  const hindi = language === "hindi";
  const primary: SpeechSegmentLang = hindi ? "hi" : "en";
  const segments: AnnouncementSegment[] = [];

  const items = Array.isArray(order.items) ? order.items : [];
  const validItems: ValidItem[] = [];
  for (const item of items) {
    const name = sanitizeSpokenText(item?.name, 80);
    const quantity = Number(item?.quantity);
    if (!name || !Number.isFinite(quantity) || quantity < 1) continue;
    validItems.push({ name, quantity, lang: nameLang(name) });
  }

  const number = spokenOrderNumber(order, language);
  const total = displayTotal(order);

  // Nothing identifying to say at all — ring-only is the honest fallback.
  if (!number && validItems.length === 0 && total === null) return [];

  segments.push({
    text: hindi ? "नया ऑर्डर आया है।" : "New order received.",
    lang: primary,
  });

  if (number) {
    segments.push({
      text: hindi ? `ऑर्डर नंबर ${number}।` : `Order number ${number}.`,
      lang: primary,
    });
  }

  if (validItems.length > 0) {
    const spokenItems = validItems.slice(0, MAX_ITEMS_SPOKEN);
    const skipped = validItems.length - spokenItems.length;
    const sentence: AnnouncementSegment[] = [];

    spokenItems.forEach((item, index) => {
      if (index > 0) {
        const isLast = index === spokenItems.length - 1;
        sentence.push({
          text: hindi
            ? HINDI_JOINER
            : isLast && spokenItems.length === 2
              ? ENGLISH_SHORT_LAST_JOINER
              : isLast
                ? ENGLISH_LAST_JOINER
                : ENGLISH_JOINER,
          lang: primary,
        });
      }
      const quantity = quantityWord(item.quantity, hindi ? "hindi" : "english");
      if (hindi) {
        // Hindi sentence: Hindi quantity, then the product name in the script
        // the restaurant typed it in (a Latin name gets an English voice).
        sentence.push({ text: quantity, lang: "hi" });
        sentence.push({ text: item.name, lang: item.lang });
      } else if (item.lang === "hi") {
        // English sentence containing a Hindi product name: speak that item
        // phrase naturally in Hindi rather than forcing an English voice on it.
        sentence.push({ text: `${quantityWord(item.quantity, "hindi")} ${item.name}`, lang: "hi" });
      } else {
        sentence.push({ text: `${quantity} ${item.name}`, lang: "en" });
      }
    });

    if (skipped > 0) {
      sentence.push({
        text: hindi
          ? ` और ${formatHindiInteger(skipped)} आइटम`
          : `, and ${formatEnglishInteger(skipped)} more items`,
        lang: primary,
      });
    }

    // Sentence case for English starts; Hindi has no letter case.
    if (!hindi) {
      const first = sentence[0];
      if (first && first.text) first.text = first.text.charAt(0).toUpperCase() + first.text.slice(1);
    }
    // Terminate in the script of the segment that actually ends the sentence,
    // so an English voice is never handed a Devanagari danda.
    const lastItemSegment = sentence[sentence.length - 1];
    appendToLast(sentence, lastItemSegment?.lang === "hi" ? "।" : ".");
    segments.push(...sentence);
  }

  if (total !== null) {
    segments.push({
      text: hindi
        ? `कुल रकम ${formatSpokenAmount(total, currency, "hindi")}।`
        : `Total: ${formatSpokenAmount(total, currency, "english")}.`,
      lang: primary,
    });
  }

  return mergeSegments(segments);
}

/** The announcement as one display string (used for logs/tests). */
export function buildOrderAnnouncement(
  order: OrderAlertOrder,
  currency: string = "INR",
  lang: AnnouncementLanguage = DEFAULT_LANGUAGE
): string | null {
  const segments = buildOrderAnnouncementSegments(order, currency, lang);
  if (segments.length === 0) return null;
  return segments.map((segment) => segment.text).join(" ").trim();
}

/**
 * Conservative upper bound on how long speaking this text could take, used as
 * the queue's stuck-speech watchdog. ~2.5 words/second at rate 0.95, padded.
 * Devanagari words tend to be a little longer to pronounce.
 */
export function estimateSpeechMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const perWord = containsDevanagari(text) ? 520 : 450;
  return Math.min(60_000, Math.max(8_000, words * perWord + 4_000));
}
