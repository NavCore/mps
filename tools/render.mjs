import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const routes = new Map([
  ['/', 'index.html'], ['/evandelja/', 'evandelja.html'],
  ['/o-projektu/', 'o-projektu.html'], ['/pravila-privatnosti', 'pravila-privatnosti.html'], ['/404.html', '404.html']
]);

// Development preview for this project's small, explicit Liquid subset.
// GitHub Pages uses Jekyll itself; this helper is never published.
export async function renderPage(filename) {
  let source = await readFile(path.join(root, filename), 'utf8');
  const page = {};
  if (source.startsWith('---')) {
    const end = source.indexOf('\n---', 3);
    for (const line of source.slice(3, end).split('\n')) {
      const match = line.match(/^([\w-]+):\s*(.*?)\s*$/);
      if (match) page[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
    }
    source = source.slice(end + 4).trimStart();
  }
  const layout = await readFile(path.join(root, '_layouts', (page.layout || 'default') + '.html'), 'utf8');
  let html = layout.replace('{{ content }}', source);
  for (let depth = 0; depth < 5 && html.includes('{% include'); depth++) {
    const matches = [...html.matchAll(/{%\s*include\s+([\w.-]+)\s*%}/g)];
    for (const match of matches) html = html.replace(match[0], await readFile(path.join(root, '_includes', match[1]), 'utf8'));
  }
  html = html.replace(/{{\s*['"]([^'"]*)['"]\s*\|\s*relative_url\s*}}/g, '$1');
  html = html.replace(/{{\s*page\.(\w+)\s*}}/g, (_, key) => page[key] || '');
  if (/{{|{%/.test(html)) throw new Error('Unsupported template expression in ' + filename);
  return html;
}
