import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** A pop-up for one task. Escape, a click outside and Close all go through `onClose`; focus returns to where it was. */
export function TaskDialog({ label, title, sub, onClose, children }: {
  label: string; title: ComponentChildren; sub?: ComponentChildren; onClose: () => void; children: ComponentChildren;
}) {
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef(document.activeElement);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (opener.current instanceof HTMLElement && opener.current !== document.body) opener.current.focus();
    };
  }, []);
  return (
    <div class="dialog-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="dialog card task-dialog" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={box}>
        <div class="dialog-head">
          <div>
            <h2 class="task-dialog-title">{title}</h2>
            {sub && <p class="muted small task-dialog-sub">{sub}</p>}
          </div>
          <button class="btn btn-small" type="button" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}
