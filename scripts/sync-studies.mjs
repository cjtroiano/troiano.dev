import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { listedStudies } from '../studies.js';

const mode = process.argv[2];
if (process.argv.length > 3 || (mode !== undefined && mode !== '--check')) {
  console.error('Usage: node scripts/sync-studies.mjs [--check]');
  process.exit(2);
}

const root = new URL('../', import.meta.url);
const site = new URL('https://troiano.dev/');
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const urls = new Set([site.href]);
const items = listedStudies.map(({ src, label, indexLabel = label, summary }) => {
  const url = new URL(src, site);
  if (url.origin !== site.origin || url.hash) throw new Error(`Expected a standalone study URL on ${site.host}: ${src}`);
  urls.add(url.href);
  const caption = summary ? ` — ${escape(summary)}` : '';
  return `          <li><a href="${escape(src)}">${escape(indexLabel)}</a>${caption}</li>`;
});

const index = readFileSync(new URL('index.html', root), 'utf8');
const list = /<ul id="listed-studies">[\s\S]*?<\/ul>/;
if (!list.test(index)) throw new Error('Missing <ul id="listed-studies"> in index.html');
const nextIndex = index.replace(list, () => ['<ul id="listed-studies">', ...items, '        </ul>'].join('\n'));
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...Array.from(urls, (url) => `  <url><loc>${escape(url)}</loc></url>`),
  '</urlset>', '',
].join('\n');

const sitemapFile = new URL('sitemap.xml', root);
for (const [name, current, next] of [
  ['index.html', index, nextIndex],
  ['sitemap.xml', existsSync(sitemapFile) ? readFileSync(sitemapFile, 'utf8') : null, sitemap],
]) {
  if (current === next) continue;
  if (mode === '--check') {
    console.error(`${name} is out of date. Run node scripts/sync-studies.mjs`);
    process.exitCode = 1;
  } else {
    writeFileSync(new URL(name, root), next);
    console.log(`Updated ${name}`);
  }
}

if (!process.exitCode) {
  console.log(`Submit to Google (optional, once after deployment): add ${new URL('sitemap.xml', site)} at https://search.google.com/search-console/sitemaps`);
}
