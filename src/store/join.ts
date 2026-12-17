/**
 * Combines several live lists into one callback that fires only once every part has answered at
 * least once, so a screen never shows a half-loaded (and misleadingly empty) result.
 */
export function joinLatest<T>(parts: number, emit: (all: T[][]) => void): Array<(v: T[]) => void> {
  const latest: Array<T[] | undefined> = new Array(parts).fill(undefined);
  return latest.map((_, i) => (v: T[]) => {
    latest[i] = v;
    if (latest.every((x) => x !== undefined)) emit(latest as T[][]);
  });
}
