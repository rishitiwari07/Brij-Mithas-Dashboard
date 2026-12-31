/** Debounce for the committed search value used by list queries. */
export const SEARCH_DEBOUNCE_MS = 300;

export interface SearchDebouncer {
  (value: string): void;
  cancel(): void;
}

export function createSearchDebouncer(
  commit: (value: string) => void,
  ms: number = SEARCH_DEBOUNCE_MS
): SearchDebouncer {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const debounced = ((value: string) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      commit(value);
    }, ms);
  }) as SearchDebouncer;
  debounced.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  return debounced;
}

/**
 * Serialises overlapping list fetches: only the newest request may apply its
 * result, so a slow older response can never overwrite newer rows or counts.
 */
export interface RequestGuard {
  begin(): number;
  isCurrent(seq: number): boolean;
}

export function createRequestGuard(): RequestGuard {
  let latest = 0;
  return {
    begin: () => ++latest,
    isCurrent: (seq) => seq === latest,
  };
}
