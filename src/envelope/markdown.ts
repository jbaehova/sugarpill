import MarkdownIt from 'markdown-it';

// One renderer for both answers so formatting never hints at which arm wrote which.
// html:false escapes raw HTML in answers; markdown-it's validateLink blocks javascript:/vbscript:/data: URLs.
const md = new MarkdownIt({ html: false, linkify: false, typographer: false, breaks: true });

// Links open in a new tab and never send a referrer.
const defaultLinkOpen =
  md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx]!;
  token.attrSet('target', '_blank');
  token.attrSet('rel', 'noopener noreferrer');
  return defaultLinkOpen(tokens, idx, options, env, self);
};
// Images in answers would trigger network requests; show their alt text instead.
md.renderer.rules.image = (tokens, idx) => {
  const token = tokens[idx]!;
  const alt = token.content || token.attrGet('alt') || 'image';
  return `<span class="md-img">[${md.utils.escapeHtml(String(alt))}]</span>`;
};

export function renderMarkdown(text: string): string {
  return md.render(text);
}
