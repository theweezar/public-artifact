// Fails the build if any article title, folder name or sentence is readable in dist/.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, findArticles, readSite, readText } from './prepare.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = resolve(process.env.ARTIFACT_SOURCE || join(APP, '..', 'html-src'));
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});

const needles = new Set(readSite(SOURCE).map((group) => group.name));
for (const article of findArticles(SOURCE)) {
  const html = readText(article.path);
  const { title, folder, file } = describe(article, html);
  [title, folder, file].forEach((n) => needles.add(n));
  for (const m of html.matchAll(/<(?:h2|h3|p)[^>]*>([^<]{40,})</g)) needles.add(m[1].trim().slice(0, 60));
}

const leaks = [];
for (const path of walk(join(APP, 'dist'))) {
  const text = readFileSync(path, 'utf8');
  for (const needle of needles) if (text.includes(needle) || path.includes(needle)) leaks.push(`${path}: ${needle}`);
}
if (leaks.length) {
  console.error(`Readable article text in dist/:\n${leaks.slice(0, 20).join('\n')}`);
  process.exit(1);
}
console.log(`Leak check passed: none of ${needles.size} titles, names and sentences are readable in dist/.`);
