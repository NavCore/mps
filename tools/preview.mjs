import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { root, routes, renderPage } from './render.mjs';

const mime = { '.json': 'application/json', '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain' };
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (routes.has(pathname)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(await renderPage(routes.get(pathname)));
    }
    if (['/evandelja', '/o-projektu', '/pravila-privatnosti/'].includes(pathname)) {
      res.writeHead(302, { Location: pathname === '/pravila-privatnosti/' ? '/pravila-privatnosti' : pathname + '/' });
      return res.end();
    }
    // Only public assets, the sitemap, and robots.txt are served directly.
    if (!pathname.startsWith('/assets/') && !['/robots.txt', '/sitemap.xml'].includes(pathname)) throw new Error('Not public');
    const target = path.resolve(root, '.' + pathname);
    if (!target.startsWith(root) || !((await stat(target)).isFile())) throw new Error('Not a file');
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { 'Content-Type': (mime[ext] || 'application/octet-stream') + (/css|javascript|html|xml|plain|json/.test(mime[ext] || '') ? '; charset=utf-8' : ''), 'Cache-Control': 'no-store' });
    res.end(await readFile(target));
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(await renderPage('404.html'));
  }
});
const port = Number(process.env.PORT || 4173);
server.listen(port, '127.0.0.1', () => console.log(`MPS preview: http://127.0.0.1:${port}`));
