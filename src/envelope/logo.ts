import svg from '../../assets/logo.svg?raw';

/**
 * The sugarpill logo: one capsule printed in halftone dots, on a white disc.
 * scripts/readme-hero.mjs draws it; `npm run readme:shots` writes assets/logo.svg.
 */
export const LOGO = 'data:image/svg+xml,' + encodeURIComponent(svg.trim());
