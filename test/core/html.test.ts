import { describe, expect, it } from 'vitest';
import {
  buildEnvelopeHtml,
  envelopeCodeHash,
  envelopeCsp,
  extractTrial,
  injectTrial,
  isBuiltEnvelope,
  readEnvelopeParts,
  sealTrial,
} from '../../src/core';
import type { EnvelopeParts } from '../../src/core';

const parts: EnvelopeParts = {
  csp: envelopeCsp('abc='),
  icon: 'data:image/svg+xml,%3Csvg%3E%3C%2Fsvg%3E',
  style: 'body{color:#111} .a::before{content:"<style>"}',
  script: 'const s = "<style>x</style>"; console.log(s, "<meta id=\\"sugarpill-csp\\">");',
  notices: '# Third-party notices\nMIT & friends',
};

async function trial() {
  const { trial } = await sealTrial({
    title: 'T',
    treatment: { label: 'A' },
    placebo: { label: 'B' },
    reveal: 'immediate',
    items: [
      { question: 'q1', treatment: '</script><script>x()</script>', placebo: 'p1' },
      { question: 'q2', treatment: 't2', placebo: 'p2' },
    ],
  });
  return trial;
}

describe('built envelopes', () => {
  it('rebuild exactly from their parts, blank or with a trial', async () => {
    const blank = buildEnvelopeHtml(parts);
    expect(readEnvelopeParts(blank)).toEqual(parts);
    expect(isBuiltEnvelope(blank)).toBe(true);
    const t = await trial();
    const sealed = injectTrial(blank, t);
    expect(sealed).toBe(buildEnvelopeHtml(parts, t));
    expect(isBuiltEnvelope(sealed)).toBe(true);
    expect(extractTrial(sealed)).toEqual(t);
    expect(readEnvelopeParts(sealed)).toEqual(parts);
  });

  it('notice anything added to the file', () => {
    const blank = buildEnvelopeHtml(parts);
    for (const edited of [
      blank.replace('<body>', '<body><script>steal()</script>'),
      blank.replace('<html lang="en">', '<html lang="en" data-ext="1">'),
      blank.replace('</head>', '<style>html{filter:invert(1)}</style>\n</head>'),
      blank.replace('<div id="app"></div>', '<div id="app"></div><img src="https://x.example/p.gif">'),
    ]) {
      expect(isBuiltEnvelope(edited)).toBe(false);
    }
    expect(isBuiltEnvelope('<!doctype html><script id="sugarpill-trial" type="application/json">null</script>')).toBe(false);
  });

  it('refuse parts that would close their own tag', () => {
    expect(() => buildEnvelopeHtml({ ...parts, script: 'a</script>b' })).toThrow(/closing tag/);
    expect(() => buildEnvelopeHtml({ ...parts, style: 'a</STYLE>' })).toThrow(/closing tag/);
  });

  it('carry a CSP that allows only the given script hash and no connections', () => {
    const csp = envelopeCsp('Kn1o+/=');
    expect(csp).toContain("script-src 'sha256-Kn1o+/='");
    expect(csp).toContain("connect-src 'none'");
    expect(csp).toContain("default-src 'none'");
  });
});

describe('envelopeCodeHash', () => {
  it('is the same for a blank envelope and every trial made from it', async () => {
    const blank = buildEnvelopeHtml(parts);
    const hash = await envelopeCodeHash(blank);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await envelopeCodeHash(injectTrial(blank, await trial()))).toBe(hash);
    expect(await envelopeCodeHash(buildEnvelopeHtml({ ...parts, notices: 'other notices' }))).toBe(hash);
    expect(await envelopeCodeHash(blank.replace(/\n/g, '\r\n'))).toBe(hash);
  });

  it('changes with the script, the style or the CSP', async () => {
    const hash = await envelopeCodeHash(buildEnvelopeHtml(parts));
    for (const changed of [
      { ...parts, script: parts.script + ';x()' },
      { ...parts, style: parts.style + 'p{}' },
      { ...parts, csp: envelopeCsp('other=') },
    ]) {
      expect(await envelopeCodeHash(buildEnvelopeHtml(changed))).not.toBe(hash);
    }
    // An extra stylesheet counts too, even outside the built parts.
    const blank = buildEnvelopeHtml(parts);
    expect(await envelopeCodeHash(blank.replace('</head>', '<style>p{}</style>\n</head>'))).not.toBe(hash);
  });

  it('works on envelopes from releases without built parts', async () => {
    const old =
      '<!doctype html><html><head><script id="sugarpill-trial" type="application/json">null</script>' +
      '<script type="module" crossorigin>console.log("<style>")</script><style rel="stylesheet">p{}</style></head></html>';
    expect(readEnvelopeParts(old)).toBeNull();
    expect(isBuiltEnvelope(old)).toBe(false);
    expect(await envelopeCodeHash(old)).toMatch(/^[0-9a-f]{64}$/);
  });
});
