import type { ComponentChildren } from 'preact';

export type NoteColour = 'done' | 'progress' | 'waiting' | 'planned' | 'overdue' | 'project';

/** A sticky note from the persona-board pin: a small square, coloured by status, full text on hover. */
export function StickyNote({ colour, title, children, meta, extra }: { colour: NoteColour; title: string; children: ComponentChildren; meta?: string; extra?: ComponentChildren }) {
  return (
    <li class={`sticky sticky-${colour}`} title={title}>
      <span class="sticky-text">{children}</span>
      {extra}
      {meta && <span class="sticky-meta">{meta}</span>}
    </li>
  );
}
