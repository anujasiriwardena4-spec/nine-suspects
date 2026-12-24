/* Local stand-in for Vercel: serves the site and runs /api/* with an in-memory Redis.
 *   node tools/dev-server.js [port]        (used by the tests and for screenshots) */
const http = require('http');
const fs = require('fs');
const path = require('path');
process.env.NS_DEV = '1';
const store = require('../api/_lib/store');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const HIDDEN = /^\/(api\/_lib|tests|tools|docs|\.git|node_modules)/;

function start(port, opts) {
  opts = opts || {};
  if (opts.redis !== false) store.setBackend(require('../tests/fake-redis').create());
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const m = url.pathname.match(/^\/api\/([a-z]+)$/);
      if (m && fs.existsSync(path.join(root, 'api', m[1] + '.js'))) return await require('../api/' + m[1] + '.js')(req, res);
      let p = url.pathname === '/' ? '/index.html' : url.pathname;
      if (HIDDEN.test(p) || p.includes('..')) { res.statusCode = 404; return res.end('not found'); }
      const file = path.join(root, p);
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end('not found'); }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      res.end(fs.readFileSync(file));
    } catch (e) { console.error(e); res.statusCode = 500; res.end('error'); }
  });
  return new Promise(resolve => server.listen(port || 0, '127.0.0.1', () => resolve(server)));
}
module.exports = { start };
if (require.main === module) start(+process.argv[2] || 5173).then(s => console.log('http://127.0.0.1:' + s.address().port));
