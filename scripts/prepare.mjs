// Turns an article from the private repo into one self-contained page.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function findArticles(root) {
  const found = [];
  for (const folder of readdirSync(root).sort()) {
    const dir = join(root, folder);
    if (folder.startsWith('.') || !statSync(dir).isDirectory()) continue;
    for (const file of readdirSync(dir).sort()) {
      if (file.endsWith('.html') && file !== 'index.html') found.push({ folder, file, path: join(dir, file) });
    }
  }
  return found;
}

// The viewer shows articles in a frame: this sends "Back" to the article's language list.
const backScript = (route) => `<script>document.addEventListener('click',function(e){var a=e.target.closest('[data-app-back]');if(a){e.preventDefault();parent.location.hash='${route}'}})</script>`;

// Outside scripts are replaced by copies installed from npm. The app fills in the real address.
export const MERMAID_PLACEHOLDER = '__MERMAID_URL__';
const MERMAID_CDN = /(<script\b[^>]*\bsrc=")https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/mermaid\/[^"]*(")/g;

// Images beside an article are published unencrypted from public/. The app fills in the site address.
export const SITE_PLACEHOLDER = '__SITE_URL__';
const LOCAL_IMAGE = /(<img\b[^>]*?\bsrc=")([\w-][\w.-]*\.(?:png|jpe?g|gif|webp|svg))(")/gi;

export function prepareArticle(html, css, backRoute = '#/', publishImage) {
  // Comments are dropped: they may quote tags such as </style> or a <link>.
  const styles = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let page = html.replace(/<link\b[^>]*href="\.\.\/main\.css"[^>]*>/, () => `<style>\n${styles}\n</style>`);
  page = page.replace(/href="index\.html"/g, 'href="#" data-app-back');
  page = page.replace(/<\/body>(?![\s\S]*<\/body>)/, () => `${backScript(backRoute)}\n</body>`);
  page = page.replace(MERMAID_CDN, `$1${MERMAID_PLACEHOLDER}$2`);
  // publishImage copies the file and returns its public path.
  if (publishImage) page = page.replace(LOCAL_IMAGE, (tag, start, file, end) => `${start}${SITE_PLACEHOLDER}${publishImage(file)}${end}`);
  const outside = html.replace(MERMAID_CDN, '').match(/<script\b[^>]*\bsrc="(?:https?:)?\/\/[^"]*"/i);
  if (outside) throw new Error(`Script from an outside address: ${outside[0]}`);
  const leftover = page.match(/(?:href|src)="(?!#|https?:|mailto:|data:|__MERMAID_URL__|__SITE_URL__)[^"]+"/);
  if (leftover) throw new Error(`Unsupported relative reference: ${leftover[0]}`);
  return page;
}

const decodeEntities = (text) => text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'");

export function describe(article, html) {
  const title = decodeEntities(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1].trim() || article.file);
  const lang = html.match(/<html[^>]*\blang="([^"]+)"/i)?.[1] || '';
  const updated = [...html.matchAll(/<time datetime="(\d{4}-\d{2}-\d{2})/g)].map((m) => m[1]).sort().at(-1) || '';
  return { title, lang, updated, folder: article.folder, file: article.file };
}

export const readText = (path) => readFileSync(path, 'utf8');

// The hierarchy of the static site: index.html names the articles, each folder's index.html lists its languages.
export function readSite(root) {
  const items = (path) => [...readText(path).matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)];
  const groups = items(join(root, 'index.html')).map(([, item]) => {
    const link = item.match(/<a href="([^"/]+)\/(?:index\.html)?">([\s\S]*?)<\/a>/);
    if (!link) throw new Error(`Unreadable entry in index.html: ${item}`);
    const [, folder, name] = link;
    const locales = items(join(root, folder, 'index.html')).map(([, entry]) => {
      const file = entry.match(/<a href="([^"]+)"/)?.[1] || null;
      // An unavailable language reads: English (en) <span>— not available yet</span>
      const label = decodeEntities(entry.replace(/<span>[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '').trim());
      return { label, file };
    });
    return { folder, name: decodeEntities(name.trim()), locales };
  });

  // Nothing may silently drop out of the viewer.
  const listed = new Set(groups.flatMap((g) => g.locales.filter((l) => l.file).map((l) => `${g.folder}/${l.file}`)));
  const onDisk = findArticles(root).map((a) => `${a.folder}/${a.file}`);
  const unlisted = onDisk.filter((path) => !listed.has(path));
  if (unlisted.length) throw new Error(`Not linked from the index pages: ${unlisted.join(', ')}`);
  const missing = [...listed].filter((path) => !onDisk.includes(path));
  if (missing.length) throw new Error(`Linked but missing: ${missing.join(', ')}`);
  return groups;
}
