/**
 * Search suggestions shown in the customer app's search bar: the restaurant
 * adds any number of short texts, and the app renders them after "Search for"
 * with automatic double quotes — e.g. `Search for 'coffee', 'biryani'?`.
 *
 * Stored in `app_settings` key `user_app_search_suggestions` as a versioned
 * JSON payload (same mechanism as Section 1/2/4 configs).
 */
export const SEARCH_SUGGESTIONS_SETTINGS_KEY = "user_app_search_suggestions";

/** Safety cap — "any number" is bounded to keep the hint readable. */
export const MAX_SEARCH_SUGGESTIONS = 30;

export interface SearchSuggestionsConfig {
  version: 1;
  suggestions: string[];
}

export function normalizeSearchSuggestionsConfig(value: unknown): SearchSuggestionsConfig {
  const raw = (value as { suggestions?: unknown } | null)?.suggestions;
  const seen = new Set<string>();
  const suggestions: string[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry !== "string") continue;
      const text = entry.trim();
      if (!text) continue;
      const lower = text.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      suggestions.push(text);
      if (suggestions.length >= MAX_SEARCH_SUGGESTIONS) break;
    }
  }
  return { version: 1, suggestions };
}
