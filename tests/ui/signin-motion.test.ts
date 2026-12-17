// The sign-in page's motion lives in the stylesheet: it moves, and stays still for reduced motion.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');

describe('the animated sign-in page', () => {
  it('the headline rises in, shapes float, the knob and dot slide, connectors draw, sparkles twinkle', () => {
    for (const k of ['signin-rise', 'signin-float', 'signin-slide', 'signin-draw', 'signin-twinkle']) expect(css).toMatch(new RegExp(`@keyframes ${k}\\b`));
    expect(css).toMatch(/hero-line[^{]*\{[^}]*animation:[^}]*signin-rise/);
    expect(css).toMatch(/\.connector[^{]*\{[^}]*animation:[^}]*signin-draw/);
    expect(css).not.toMatch(/signin-actions[^{]*\{[^}]*animation/); // the Sign in button is there at once
  });

  it('stays still for people with reduced motion on', () => {
    const block = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(block).toMatch(/\.signin \*[^{]*\{[^}]*animation: none !important/);
  });
});
