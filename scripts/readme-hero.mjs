#!/usr/bin/env node
/**
 * The picture at the top of the README: two capsules that look the same, each with its price per
 * answer, printed in halftone dots like a picture in a newspaper. It is made by code so that it can
 * be remade: a small shading model says how light each point is, and a dot of the matching size is
 * put there. `npm run readme:shots` renders it to assets/readme/hero.png and hero-dark.png.
 */
const W = 800;
const H = 370;
/** The two capsules: where they lie and how far they are turned. */
const CAPSULES = [
  { cx: 205, cy: 132, rot: -0.5 },
  { cx: 580, cy: 136, rot: -0.44 },
];
const HALF = 118; // half the length of a capsule
const R = 47; // its radius
const K = HALF - R;
const SEAM = -6; // where the dark half ends, along the capsule
const PITCH = 6.2; // distance between dots

const norm = (v) => {
  const d = Math.hypot(...v);
  return v.map((a) => a / d);
};
const LIGHT = norm([-0.45, -0.65, 0.62]);
const HALFWAY = norm([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);

/** A point of the picture in a capsule's own frame: x along it, y across it. */
function local(c, px, py) {
  const dx = px - c.cx;
  const dy = py - c.cy;
  const co = Math.cos(-c.rot);
  const si = Math.sin(-c.rot);
  return [dx * co - dy * si, dx * si + dy * co];
}
/** Distance to a capsule's edge, negative inside. */
const edge = (x, y) => Math.hypot(Math.max(Math.abs(x) - K, 0), y) - R;

/** How light a capsule's surface is at a point inside it: 0 is black, 1 is white. */
function surface(c, x, y) {
  const qx = Math.max(-K, Math.min(K, x));
  const nx = (x - qx) / R;
  const ny = y / R;
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  const co = Math.cos(c.rot);
  const si = Math.sin(c.rot);
  const gx = nx * co - ny * si;
  const gy = nx * si + ny * co;
  const diffuse = Math.max(0, gx * LIGHT[0] + gy * LIGHT[1] + nz * LIGHT[2]);
  const shine = Math.pow(Math.max(0, gx * HALFWAY[0] + gy * HALFWAY[1] + nz * HALFWAY[2]), 46);
  return x < SEAM ? Math.min(1, 0.17 * (0.25 + 0.9 * diffuse) + shine * 0.95) : Math.min(1, 0.42 + 0.95 * diffuse + shine);
}
/** How light the paper is under the capsules' shadows. */
function shadow(px, py) {
  let t = 1;
  for (const c of CAPSULES) {
    const d = edge(...local(c, px - 15, py - 17));
    if (d < 0) t = Math.min(t, 0.66);
    else if (d < 9) t = Math.min(t, 0.66 + (0.34 * d) / 9);
  }
  return t;
}

/**
 * The picture as an SVG string on no background.
 * On a light page the dots are dark ink, bigger where the picture is darker. On a dark page they
 * are light, bigger where the picture is lighter, and there is no shadow.
 */
export function heroSvg({ dark = false } = {}) {
  const ink = dark ? '#e6edf3' : '#111111';
  const co = Math.cos(Math.PI / 4);
  const si = Math.sin(Math.PI / 4);
  const dot = (x, y, amount) => {
    const r = Math.min(PITCH * 0.71, PITCH * 0.8 * Math.sqrt(amount));
    return r > 0.45 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}"/>` : '';
  };
  const bodies = CAPSULES.map(() => '');
  let ground = '';
  for (let u = -700; u < 900; u += PITCH) {
    for (let v = -700; v < 900; v += PITCH) {
      const x = u * co - v * si;
      const y = u * si + v * co;
      if (x < 0 || y < 0 || x > W || y > 250) continue;
      // A dot belongs to the capsule it is nearest to, if it reaches into it at all.
      const near = CAPSULES.map((c) => edge(...local(c, x, y)));
      const i = near[0] < near[1] ? 0 : 1;
      if (near[i] < PITCH) {
        const [lx, ly] = local(CAPSULES[i], x, y);
        // Just outside the edge, take the tone of the nearest point inside.
        const pull = near[i] > -0.5 ? (R - 0.5) / (R + near[i]) : 1;
        const qx = Math.max(-K, Math.min(K, lx));
        const t = surface(CAPSULES[i], qx + (lx - qx) * pull, ly * pull);
        bodies[i] += dot(x, y, dark ? t : 1 - t);
      }
      if (!dark) ground += dot(x, y, 1 - shadow(x, y));
    }
  }
  const frame = (c) => `translate(${c.cx} ${c.cy}) rotate(${((c.rot * 180) / Math.PI).toFixed(2)})`;
  const pill = `x="${-HALF}" y="${-R}" width="${2 * HALF}" height="${2 * R}" rx="${R}"`;
  const defs = CAPSULES.map((c, i) => `<clipPath id="c${i}"><rect ${pill} transform="${frame(c)}"/></clipPath>`).join('');
  const hole = `<mask id="paper"><rect width="${W}" height="${H}" fill="#fff"/>${CAPSULES.map((c) => `<rect ${pill} transform="${frame(c)}" fill="#000"/>`).join('')}</mask>`;
  const lines = CAPSULES.map(
    (c) => `<g transform="${frame(c)}" fill="none" stroke="${ink}" stroke-width="2.2"><rect ${pill}/><path d="M${SEAM} ${-R}V${R}"/></g>`,
  ).join('');
  const price = (x, amount) =>
    `<text x="${x}" y="322" text-anchor="middle" font-weight="500" font-size="34">${amount}</text>` +
    `<text x="${x}" y="350" text-anchor="middle" font-size="15" letter-spacing="2">PER ANSWER</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>${defs}${hole}</defs>
<g fill="${ink}" mask="url(#paper)">${ground}</g>
${bodies.map((b, i) => `<g fill="${ink}" clip-path="url(#c${i})">${b}</g>`).join('\n')}
${lines}
<g fill="${ink}" font-family="'IBM Plex Mono', monospace">${price(215, '$0.12')}${price(590, '$0.0008')}</g>
</svg>`;
}
