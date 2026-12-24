'use strict';
/* Nine Suspects: tiny Redis client over Upstash's REST API (no dependencies). Server only. */
let backend = null; // tests and the local dev server plug in a fake here: async (argsArray) => result

function creds() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}
const ready = () => !!backend || !!creds();
const secretMaterial = () => (creds() ? creds().token : null);
function setBackend(fn) { backend = fn; }

async function post(url, token, body) {
  const r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('redis ' + r.status); }
  if (!r.ok) throw new Error((j && j.error) || 'redis ' + r.status);
  return j;
}
async function cmd(...args) {
  args = args.map(String);
  if (backend) return backend(args);
  const c = creds();
  if (!c) throw new Error('store-offline');
  const j = await post(c.url, c.token, args);
  if (j.error) throw new Error(j.error);
  return j.result;
}
async function pipeline(list) {
  list = list.map(a => a.map(String));
  if (backend) { const out = []; for (const a of list) out.push(await backend(a)); return out; }
  const c = creds();
  if (!c) throw new Error('store-offline');
  const rows = await post(c.url + '/pipeline', c.token, list);
  return rows.map(r => { if (r.error) throw new Error(r.error); return r.result; });
}
module.exports = { cmd, pipeline, ready, setBackend, secretMaterial };
