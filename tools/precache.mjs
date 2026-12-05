import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

// Files the app needs to start without a network: the page, styles, scripts and PDF fonts (not the large preview screenshots).
export function listShell(root) {
  const out = ['./', 'index.html'];
  const walk = (dir) => { for (const f of readdirSync(path.join(root, dir))) { const rel = `${dir}/${f}`; if (statSync(path.join(root, rel)).isDirectory()) walk(rel); else if (!rel.endsWith('package.json')) out.push(rel); } };
  for (const d of ['css', 'js', 'fonts']) walk(d);
  out.push('assets/favicon.svg');
  return out.filter((f) => { try { return f === './' || statSync(path.join(root, f)).isFile(); } catch { return false; } });
}
