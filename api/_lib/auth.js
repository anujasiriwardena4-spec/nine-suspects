'use strict';
/* Nine Suspects: accounts. scrypt password hashes, signed HttpOnly session cookies, rate limits. Server only. */
const crypto = require('crypto');
const { promisify } = require('util');
const store = require('./store');
const scrypt = promisify(crypto.scrypt);

const COOKIE = 'ns_session';
const SESSION_SECONDS = 30 * 86400;

// The signing key comes from NS_SECRET if set, otherwise from the database token (a secret only the server has).
function keyBytes(label) {
  const base = process.env.NS_SECRET || store.secretMaterial() || 'nine-suspects-dev-key-not-secret';
  return crypto.createHash('sha256').update(label + '|' + base).digest();
}
const isDevKey = () => !process.env.NS_SECRET && !store.secretMaterial();

const b64u = buf => Buffer.from(buf).toString('base64url');
const mac = s => crypto.createHmac('sha256', keyBytes('session')).update(s).digest('base64url');
function sign(payload) { const b = b64u(JSON.stringify(payload)); return b + '.' + mac(b); }
function verify(token) {
  if (typeof token !== 'string' || token.length > 600) return null;
  const i = token.indexOf('.');
  if (i < 1) return null;
  const b = token.slice(0, i), m = token.slice(i + 1);
  const want = mac(b);
  if (m.length !== want.length || !crypto.timingSafeEqual(Buffer.from(m), Buffer.from(want))) return null;
  try {
    const p = JSON.parse(Buffer.from(b, 'base64url').toString('utf8'));
    return p && typeof p.u === 'string' && p.exp > Date.now() ? p : null;
  } catch (e) { return null; }
}
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
const session = req => { const p = verify(cookies(req)[COOKIE]); return p ? p.u : null; };
function cookieHeader(token, clear) {
  const secure = process.env.NS_DEV ? '' : ' Secure;';
  return `${COOKIE}=${clear ? '' : token}; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=${clear ? 0 : SESSION_SECONDS}`;
}
const makeSession = username => sign({ u: username, exp: Date.now() + SESSION_SECONDS * 1000 });

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return 's1$' + salt.toString('base64') + '$' + key.toString('base64');
}
async function checkPassword(pw, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 's1') return false;
  const salt = Buffer.from(parts[1], 'base64'), want = Buffer.from(parts[2], 'base64');
  const got = await scrypt(pw, salt, want.length, { N: 16384, r: 8, p: 1 });
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

const USERNAME = /^[A-Za-z0-9_]{3,16}$/;
const RESERVED = new Set(['admin', 'administrator', 'moderator', 'system', 'ninesuspects', 'nine_suspects', 'support', 'staff', 'claude', 'anthropic', 'root']);
function checkCredentials(username, password) {
  if (typeof username !== 'string' || !USERNAME.test(username)) return 'Usernames are 3 to 16 letters, numbers or underscores.';
  if (RESERVED.has(username.toLowerCase())) return 'That username is reserved.';
  if (typeof password !== 'string' || password.length < 8) return 'Passwords need at least 8 characters.';
  if (password.length > 128) return 'Passwords can be at most 128 characters.';
  return null;
}
// Counts attempts per key in a time window. Returns true while under the limit.
async function underLimit(key, limit, windowSeconds) {
  const n = Number(await store.cmd('INCR', key));
  if (n === 1) await store.cmd('EXPIRE', key, windowSeconds);
  return n <= limit;
}

module.exports = { session, makeSession, cookieHeader, hashPassword, checkPassword, checkCredentials, underLimit, sign, verify, keyBytes, isDevKey, COOKIE };
