#!/usr/bin/env node
/**
 * The sugarpill pictures: capsules printed in halftone dots, like a picture in a newspaper. They are
 * made by code so that they can be remade: a small shading model says how light each point is, and a
 * dot of the matching size is put there.
 *
 *   heroSvg()  two capsules that look the same, each with its price per answer (top of the README)
 *   logoSvg()  one capsule on a white disc (the logo)
 *
 * `npm run readme:shots` writes them to assets/.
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
function shadow(capsules, px, py) {
  let t = 1;
  for (const c of capsules) {
    const d = edge(...local(c, px - 15, py - 17));
    if (d < 0) t = Math.min(t, 0.66);
    else if (d < 9) t = Math.min(t, 0.66 + (0.34 * d) / 9);
  }
  return t;
}

/**
 * Capsules as SVG content: the dots, then the outlines.
 * On a light page the dots are dark ink, bigger where the picture is darker. On a dark page they
 * are light, bigger where the picture is lighter, and there is no shadow.
 * box: [x0, y0, x1, y1] to fill with dots. id: a prefix that keeps this picture's ids its own.
 */
function capsules(list, { dark = false, ink, pitch = PITCH, line = 2.2, box, id = 'c' }) {
  const co = Math.cos(Math.PI / 4);
  const si = Math.sin(Math.PI / 4);
  const least = 0.45 * (pitch / PITCH); // smaller dots are left out
  const dot = (x, y, amount) => {
    const r = Math.min(pitch * 0.71, pitch * 0.8 * Math.sqrt(amount));
    return r > least ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}"/>` : '';
  };
  const bodies = list.map(() => '');
  let ground = '';
  for (let u = -700; u < 900; u += pitch) {
    for (let v = -700; v < 900; v += pitch) {
      const x = u * co - v * si;
      const y = u * si + v * co;
      if (x < box[0] || y < box[1] || x > box[2] || y > box[3]) continue;
      // A dot belongs to the capsule it is nearest to, if it reaches into it at all.
      const near = list.map((c) => edge(...local(c, x, y)));
      const i = near.indexOf(Math.min(...near));
      if (near[i] < pitch) {
        const [lx, ly] = local(list[i], x, y);
        // Just outside the edge, take the tone of the nearest point inside.
        const pull = near[i] > -0.5 ? (R - 0.5) / (R + near[i]) : 1;
        const qx = Math.max(-K, Math.min(K, lx));
        const t = surface(list[i], qx + (lx - qx) * pull, ly * pull);
        bodies[i] += dot(x, y, dark ? t : 1 - t);
      }
      if (!dark) ground += dot(x, y, 1 - shadow(list, x, y));
    }
  }
  const frame = (c) => `translate(${c.cx} ${c.cy}) rotate(${((c.rot * 180) / Math.PI).toFixed(2)})`;
  const pill = `x="${-HALF}" y="${-R}" width="${2 * HALF}" height="${2 * R}" rx="${R}"`;
  const [x0, y0, x1, y1] = box;
  const defs = list.map((c, i) => `<clipPath id="${id}${i}"><rect ${pill} transform="${frame(c)}"/></clipPath>`).join('');
  const hole = `<mask id="${id}p"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="#fff"/>${list
    .map((c) => `<rect ${pill} transform="${frame(c)}" fill="#000"/>`)
    .join('')}</mask>`;
  const lines = list
    .map((c) => `<g transform="${frame(c)}" fill="none" stroke="${ink}" stroke-width="${line}"><rect ${pill}/><path d="M${SEAM} ${-R}V${R}"/></g>`)
    .join('');
  return `<defs>${defs}${hole}</defs>
<g fill="${ink}" mask="url(#${id}p)">${ground}</g>
${bodies.map((b, i) => `<g fill="${ink}" clip-path="url(#${id}${i})">${b}</g>`).join('\n')}
${lines}`;
}

/** The README picture as an SVG string on no background: both capsules with their prices. */
export function heroSvg({ dark = false } = {}) {
  const ink = dark ? '#e6edf3' : '#111111';
  const price = (x, amount) =>
    `<text x="${x}" y="322" text-anchor="middle" font-weight="500" font-size="34">${amount}</text>` +
    `<text x="${x}" y="350" text-anchor="middle" font-size="15" letter-spacing="2">PER ANSWER</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
${capsules(CAPSULES, { dark, ink, box: [0, 0, W, 250] })}
<g fill="${ink}" font-family="'IBM Plex Mono', monospace">${price(215, '$0.12')}${price(590, '$0.0008')}</g>
</svg>`;
}

/**
 * The logo as an SVG string: one capsule on a white disc. The dots are coarser and the outline is
 * heavier than in the README picture, so that it still reads at the size of a browser tab's icon.
 */
export function logoSvg() {
  const one = [{ cx: 0, cy: 0, rot: -0.5 }];
  const [cx, cy, r] = [8, 9, 158];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${cx - r} ${cy - r} ${2 * r} ${2 * r}">
<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff"/>
${capsules(one, { ink: '#111111', pitch: 10, line: 7, box: [cx - r, cy - r, cx + r, cy + r], id: 'l' })}
</svg>`;
}
