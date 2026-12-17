import type { ComponentChildren } from 'preact';

/** A titled card that is also a labelled region. */
export function Section({ title, label, count, children, actions }: {
  title: string; label?: string; count?: number; children: ComponentChildren; actions?: ComponentChildren;
}) {
  return (
    <section class="card" aria-label={label ?? title} style={{ marginBottom: '16px' }}>
      <div class="card-head">
        <div class="toolbar">
          <h2 class="person-name" style={{ fontSize: '14px' }}>{title}</h2>
          {count !== undefined && <span class="count" aria-label={`${count} ${count === 1 ? 'line' : 'lines'}`}>{count}</span>}
        </div>
        {actions}
      </div>
      <div class="card-body">{children}</div>
    </section>
  );
}
