// Draws the green ribbon art (after Deepak's reference design-reference/deepak-ref-green-ribbons.webp:
// glossy green ribbons with fine parallel lines on cream). Our own drawing: only the system is taken.
// Run: node tools/draw-ribbons.mjs  → public/brand/ribbons.svg (side panel), public/brand/email-ribbons.svg
import fs from 'node:fs';

const CREAM = '#F5F1E2';
const mix = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
/** One ribbon: the same path stroked in narrowing layers, deep green outside to lime inside, with fine lines. */
function ribbon(d, width) {
  const layers = [];
  const n = Math.round(width);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const base = t < 0.75 ? mix('#1E5A0E', '#B9DE2C', t / 0.75) : mix('#B9DE2C', '#E6F37A', (t - 0.75) / 0.25);
    const colour = i % 2 ? mix(base, '#123D08', 0.16) : base; // alternate bands: the fine lines
    layers.push(`<path d="${d}" stroke="${colour}" stroke-width="${(width - i).toFixed(1)}"/>`);
  }
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${layers.join('')}</g>`;
}
function svg(w, h, ribbons, note) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<!-- ${note} -->
<rect width="${w}" height="${h}" fill="${CREAM}"/>
${ribbons.map(([d, wd]) => ribbon(d, wd)).join('\n')}
</svg>
`;
}
const NOTE = "Our own drawing in the system of Deepak's reference (design-reference/deepak-ref-green-ribbons.webp): green ribbons with fine lines on cream.";

// Side panel: ribbons meander down the right edge (clear of the menu text) and gather at the foot.
fs.writeFileSync('public/brand/ribbons.svg', svg(240, 900, [
  ['M 262 70 C 185 115, 182 205, 228 245 S 272 335, 208 385 S 168 470, 222 520 S 276 600, 212 665', 22],
  ['M 268 330 C 222 352, 232 430, 262 452', 16],
  ['M 205 690 C 140 712, 150 800, 212 810 S 282 758, 240 722 S 150 760, 122 862 S 165 935, 255 902', 26],
  ['M -30 885 C 30 820, 92 858, 112 932', 20],
], NOTE));

fs.writeFileSync('public/brand/email-ribbons.svg', svg(600, 120, [
  ['M -30 78 C 50 10, 120 125, 205 62 S 320 -12, 365 58 S 470 132, 525 52 S 610 18, 650 70', 30],
  ['M -20 135 C 70 92, 140 160, 235 112 S 385 70, 455 128', 24],
  ['M 380 -25 C 420 40, 505 42, 545 -12', 22],
], NOTE).replace('width="600" height="120"', 'width="1200" height="240"'));
console.log('drawn');
