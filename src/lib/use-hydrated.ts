"use client";

import { useEffect, useState } from "react";

/**
 * Returns `false` during SSR and during the first client render (hydration
 * pass), then flips to `true` after `useEffect` fires on the client.
 *
 * Purpose: gate time-sensitive computations (`isToday()`, `new Date()`,
 * `Date.now()`, locale-dependent formatters) so the server-rendered HTML
 * and the first client render produce identical output. Without this gate,
 * any `new Date()` call in the render path is a hydration-mismatch waiting
 * to happen — the mock-data module evaluates `Date.now()` separately on the
 * server and on the client, and if those two evaluations cross a date
 * boundary (or sit in different timezones), `isToday()` returns different
 * answers and React throws the "server rendered text didn't match" error.
 *
 * Pattern:
 *   const hydrated = useHydrated();
 *   const todayCount = hydrated
 *     ? items.filter((i) => isToday(new Date(i.created_at))).length
 *     : 0; // stable placeholder during SSR + first client render
 *
 * The placeholder is replaced with the real value immediately after
 * hydration — the user sees a single-frame flash of `0` then the real
 * number, which is invisible on a fast connection and far preferable to a
 * hydration error that tears the whole subtree.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  return hydrated;
}
