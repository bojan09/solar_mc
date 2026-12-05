// V3.6 small, safe Markdown subset for documentation. No dependencies, no raw HTML: the whole input is escaped first.
// Block: ## / ### / #### headings, "- " bullets, "1. " numbered steps, "> " note, blank-line paragraphs.
// Inline: **bold**, *italic*, `code`, [text](#/route or https://url), ![alt](img:<imageId>).
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => MAP[c]);
const IMG_OK = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const LINK_OK = /^(#\/[A-Za-z0-9/_\-?=&;.%]*|https:\/\/[^\s"'<>()]+)$/;

export function inline(src, image = () => null) {
  let s = esc(src);
  s = s.replace(/!\[([^\]]*)\]\(img:([A-Za-z0-9_]+)\)/g, (_, alt, id) => {
    const url = image(id);
    return url && IMG_OK.test(url) ? `<img class="kb-img" src="${url}" alt="${alt}" loading="lazy">` : '';
  });
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
    const raw = url.replace(/&amp;/g, '&');
    if (!LINK_OK.test(raw)) return text;
    return raw.startsWith('#') ? `<a href="${esc(raw)}">${text}</a>` : `<a href="${esc(raw)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  });
  return s;
}

export function renderMarkdown(src, { image } = {}) {
  const lines = String(src ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let list = null, para = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '), image)}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const line of lines) {
    const h = /^(#{1,4})\s+(.+)$/.exec(line);
    const ul = /^\s*[-*]\s+(.+)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    const q = /^>\s?(.*)$/.exec(line);
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if (h) { flushPara(); flushList(); const n = Math.max(2, h[1].length); out.push(`<h${n}>${inline(h[2], image)}</h${n}>`); continue; }
    if (ul || ol) {
      flushPara();
      const tag = ul ? 'ul' : 'ol';
      if (list !== tag) { flushList(); out.push(`<${tag}>`); list = tag; }
      out.push(`<li>${inline((ul || ol)[1], image)}</li>`);
      continue;
    }
    if (q) { flushPara(); flushList(); out.push(`<blockquote>${inline(q[1], image)}</blockquote>`); continue; }
    flushList(); para.push(line.trim());
  }
  flushPara(); flushList();
  return out.join('\n');
}

// Plain text for search and summaries (markers removed).
export const plainText = (src) => String(src ?? '').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*`_-]+/g, ' ').replace(/\s+/g, ' ').trim();
