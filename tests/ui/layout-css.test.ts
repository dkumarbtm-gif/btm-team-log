// Layout rules that only the stylesheet can show.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');

it('the summary’s right column scrolls with the page, so a long project list is never cut off', () => {
  expect(css).not.toMatch(/\.summary-side\s*\{[^}]*sticky/);
});
