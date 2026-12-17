/** Shown until a screen's first live data arrives, so empty states never flash. */
export function LoadingCard() {
  return <div class="card empty" aria-live="polite">Loading…</div>;
}
