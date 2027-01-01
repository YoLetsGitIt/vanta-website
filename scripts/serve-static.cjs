// Serves the static export (out/) for the browser tests the way GitHub Pages does:
// clean URLs (/a, /a/ → a.html or a/index.html) and 404.html, with status 404, for
// anything else (short links like /b/<slug> are routed there). No dependencies.
// node scripts/serve-static.cjs out 3030
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(process.argv[2] || 'out'), port = Number(process.argv[3] || 3030);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0].split('#')[0]));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  const bare = file.replace(/[\\/]+$/, '');
  const hit = [file, `${bare}.html`, path.join(file, 'index.html')].find(isFile);
  const target = hit || path.join(root, '404.html');
  res.writeHead(hit ? 200 : 404, { 'content-type': types[path.extname(target)] || 'application/octet-stream' });
  if (!isFile(target)) return res.end('Not found');
  fs.createReadStream(target).pipe(res);
}).listen(port, () => console.log(`serving ${root} on http://127.0.0.1:${port}`));
