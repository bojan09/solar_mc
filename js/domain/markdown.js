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

// Block structure, shared by the HTML renderer and the PDF writer.
export function parseBlocks(src) {
  const lines = String(src ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let list = null, para = [];
  const flushPara = () => { if (para.length) { out.push({ t: 'p', text: para.join(' ') }); para = []; } };
  const flushList = () => { list = null; };
  for (const line of lines) {
    const h = /^(#{1,4})\s+(.+)$/.exec(line);
    const ul = /^\s*[-*]\s+(.+)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    const q = /^>\s?(.*)$/.exec(line);
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if (h) { flushPara(); flushList(); out.push({ t: 'h', n: Math.max(2, h[1].length), text: h[2] }); continue; }
    if (ul || ol) {
      flushPara();
      const t = ul ? 'ul' : 'ol';
      if (!list || list.t !== t) { list = { t, items: [] }; out.push(list); }
      list.items.push((ul || ol)[1]);
      continue;
    }
    if (q) { flushPara(); flushList(); out.push({ t: 'q', text: q[1] }); continue; }
    flushList(); para.push(line.trim());
  }
  flushPara();
  return out;
}

export function renderMarkdown(src, { image } = {}) {
  return parseBlocks(src).map((b) => {
    if (b.t === 'h') return `<h${b.n}>${inline(b.text, image)}</h${b.n}>`;
    if (b.t === 'p') return `<p>${inline(b.text, image)}</p>`;
    if (b.t === 'q') return `<blockquote>${inline(b.text, image)}</blockquote>`;
    return `<${b.t}>${b.items.map((x) => `<li>${inline(x, image)}</li>`).join('')}</${b.t}>`;
  }).join('\n');
}

// Plain text for search and summaries (markers removed).
export const plainText = (src) => String(src ?? '').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*`_-]+/g, ' ').replace(/\s+/g, ' ').trim();
