'use strict';
/* Nine Suspects: small request/response helpers that behave the same on Vercel and in the local dev server. */
const crypto = require('crypto');
const store = require('./store');

function send(res, status, body, headers) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (headers) for (const k in headers) res.setHeader(k, headers[k]);
  res.end(JSON.stringify(body));
}
function query(req) { return new URL(req.url, 'http://localhost').searchParams; }
async function body(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return null; } }
    return typeof req.body === 'object' ? req.body : null;
  }
  const chunks = [];
  let size = 0;
  for await (const ch of req) { size += ch.length; if (size > 20000) return null; chunks.push(ch); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'); } catch (e) { return null; }
}
// POST guard: JSON only, and same-origin when the browser says where the request came from.
function guardPost(req, res) {
  if (req.method !== 'POST') { send(res, 405, { error: 'method-not-allowed' }, { Allow: 'POST' }); return false; }
  if (!/^application\/json/i.test(req.headers['content-type'] || '')) { send(res, 415, { error: 'json-only' }); return false; }
  const origin = req.headers.origin;
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch (e) { /* bad origin */ }
    if (host !== req.headers.host) { send(res, 403, { error: 'bad-origin' }); return false; }
  }
  return true;
}
const clientIp = req => String(req.headers['x-forwarded-for'] || req.socket && req.socket.remoteAddress || 'ip').split(',')[0].trim();
const randHex = bytes => crypto.randomBytes(bytes).toString('hex');
module.exports = { send, query, body, guardPost, clientIp, randHex, store };
