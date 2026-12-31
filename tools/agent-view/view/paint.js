// The colours. Each agent owns one paint and keeps it in every view.
// hot: the step it is on. deep: finished steps. stripes: the line, outer edge first. ask: the wall when it needs you.
// A stripe keeps its colour on every wall. Only a pale one gets a strong colour on the light wall of a question.
export const PAINTS = [
  { name: 'vermilion', hot: '#FF4A1C', ink: '#2B0413', deep: '#5A0B2E', stripes: ['#FFF1DC', '#FFC21A', '#FF9EC4'], ask: { wall: '#FFE7CC', ink: '#5A0B2E', stripes: ['#FF4A1C', '#FFB000', '#5A0B2E'] } },
  { name: 'ultramarine', hot: '#2437F0', ink: '#FFFFFF', deep: '#0A0F4F', stripes: ['#FFFFFF', '#7FE3FF', '#FF8A3C'], ask: { wall: '#D3F3FF', ink: '#0A0F4F', stripes: ['#0A0F4F', '#2437F0', '#FF8A3C'] } },
  { name: 'marigold', hot: '#FFB300', ink: '#2E1600', deep: '#4A2500', stripes: ['#E8262A', '#FFF6DC', '#0E7C86'], ask: { wall: '#FFF1C9', ink: '#4A2500', stripes: ['#E8262A', '#FFB300', '#0E7C86'] } },
  { name: 'green', hot: '#006F46', ink: '#FFFFFF', deep: '#002E22', stripes: ['#C8F542', '#FFFFFF', '#FFB300'], ask: { wall: '#DDF9B4', ink: '#002E22', stripes: ['#006F46', '#002E22', '#FFB300'] } },
  { name: 'pink', hot: '#FF77B7', ink: '#3A0322', deep: '#5C0838', stripes: ['#FFFFFF', '#E4003A', '#FFC21A'], ask: { wall: '#FFE3F0', ink: '#5C0838', stripes: ['#5C0838', '#E4003A', '#FFC21A'] } },
  { name: 'sky', hot: '#18B7D9', ink: '#03222F', deep: '#063B52', stripes: ['#FFFFFF', '#FF5A2B', '#FFD23A'], ask: { wall: '#D9F7FF', ink: '#063B52', stripes: ['#063B52', '#FF5A2B', '#FFD23A'] } },
  { name: 'lime', hot: '#B9E61A', ink: '#142600', deep: '#1F3A00', stripes: ['#0B6B3A', '#FFFFFF', '#FF4FA0'], ask: { wall: '#F0FFC0', ink: '#1F3A00', stripes: ['#0B6B3A', '#1F3A00', '#FF4FA0'] } },
  { name: 'graphite', hot: '#2B2F38', ink: '#FFFFFF', deep: '#0B0C0F', stripes: ['#FFFFFF', '#FF4A1C', '#FFC21A'], ask: { wall: '#ECEEF2', ink: '#0B0C0F', stripes: ['#0B0C0F', '#FF4A1C', '#FFC21A'] } },
];

// ---- Mixing in OKLab, so a blend of two paints stays as vivid as its ends ------------------------
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const hex = (c) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
const lin = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, gam = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const lab = (h) => {
  const [r, g, b] = rgb(h).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const unlab = ([L, a, b]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return hex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(gam));
};
export const mix = (a, b, share) => { const x = lab(a), y = lab(b); return unlab(x.map((v, i) => v + (y[i] - v) * share)); };
export const contrast = (a, b) => { const [x, y] = [a, b].map((h) => { const [r, g, c] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * c; }).sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// Finished steps run from deep towards hot, and stop while white text still reads on them.
export function doneWall(paint, i, count) {
  let most = 0.55;
  while (most > 0 && contrast(mix(paint.deep, paint.hot, most), '#FFFFFF') < 6) most -= 0.05;
  return mix(paint.deep, paint.hot, most * (i + 1) / Math.max(1, count));
}
// Steps to come run from the hot colour towards the page.
export function todoWall(paint, i, count, dark) {
  const from = 0.5 + 0.42 * (i / Math.max(1, count - 1));
  return dark ? mix(paint.deep, '#15171B', 0.15 + 0.7 * (i / Math.max(1, count - 1))) : mix(paint.hot, '#FFFFFF', from);
}
export const todoInk = (paint, dark) => dark ? mix(paint.hot, '#FFFFFF', 0.8) : paint.deep;
export const softOn = (wall, ink) => mix(wall, ink, 0.86);
// The line where it stands on the page itself: --a for a light page, --b for a dark one.
export const lineOf = ({ stripes, ask }) => Object.fromEntries([...ask.stripes.map((c, i) => [`--a${i}`, c]), ...stripes.map((c, i) => [`--b${i}`, c])]);

// Every agent gets its own paint when it first appears, in the order above, and keeps it. A paint is used again only
// when none is free. The reader hands them out, so every page shows the same colours.
export const paintOf = (agent) => PAINTS[(agent?.paint ?? 0) % PAINTS.length];
// The wall an agent stands on, with its text and its line: hot, light when it needs you, dark when it is closed.
export function lookOf(agent) {
  const { hot, ink, deep, stripes, ask } = paintOf(agent);
  return agent.status === 'needs' ? ask : agent.status === 'closed' ? { stripes, wall: deep, ink: '#FFFFFF' } : { stripes, wall: hot, ink };
}
export function painter() {
  const given = new Map();
  return (agents) => {
    const here = new Set(agents.map((a) => a.id));
    for (const a of agents) {
      if (!given.has(a.id)) {
        const used = PAINTS.map((_, i) => [...given].filter(([id, p]) => p === i && here.has(id)).length);
        given.set(a.id, used.indexOf(Math.min(...used)));
      }
      a.paint = given.get(a.id);
    }
    return agents;
  };
}
