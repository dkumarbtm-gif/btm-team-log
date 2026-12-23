/** Calls `cb` when the person comes back to this window or tab, at most once every `gap` ms. */
export function onWake(cb: () => void, gap = 10_000): () => void {
  let last = -Infinity;
  const tell = () => {
    if (document.visibilityState === 'hidden' || Date.now() - last < gap) return;
    last = Date.now();
    cb();
  };
  window.addEventListener('focus', tell);
  document.addEventListener('visibilitychange', tell);
  return () => {
    window.removeEventListener('focus', tell);
    document.removeEventListener('visibilitychange', tell);
  };
}
