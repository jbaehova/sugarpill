/**
 * The sugarpill mark: a scored white tablet. The full mark carries the imprint "SP 2", the
 * prefix of every ballot code; the small one drops it, for sizes where it could not be read.
 * Both need explicit width/height: without an intrinsic size TopNavigation squeezes the title.
 */
const INK = '#0f141a';
const tablet = (imprint: string) =>
  `<g transform="rotate(-14 52 52)"><circle cx="52" cy="52" r="46" fill="#fff" stroke="${INK}" stroke-width="6"/>` +
  `<path d="M6 52h92" stroke="${INK}" stroke-width="6"/>${imprint}</g>`;
const IMPRINT =
  `<g font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="800" font-size="27" text-anchor="middle" fill="${INK}">` +
  `<text x="52" y="41">SP</text><text x="52" y="84">2</text></g>`;
const uri = (size: number, body: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 104 104">${body}</svg>`,
  );

export const MARK = uri(104, tablet(IMPRINT));
export const MARK_SMALL = uri(32, tablet(''));
