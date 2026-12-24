/* A small in-memory stand-in for Redis (the commands the game uses), with Upstash REST result shapes. */
function create() {
  const data = new Map(), exp = new Map();
  const live = k => { if (exp.has(k) && exp.get(k) <= Date.now()) { data.delete(k); exp.delete(k); } return data.has(k); };
  const hash = k => { live(k); if (!data.has(k)) data.set(k, new Map()); return data.get(k); };
  const zset = hash;
  const zsorted = z => Array.from(z.entries()).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1));
  return async function run(a) {
    const c = a[0].toUpperCase();
    switch (c) {
      case 'PING': return 'PONG';
      case 'GET': return live(a[1]) ? data.get(a[1]) : null;
      case 'SET': {
        const nx = a.slice(3).map(x => x.toUpperCase()).includes('NX');
        if (nx && live(a[1])) return null;
        data.set(a[1], a[2]);
        const i = a.findIndex(x => x.toUpperCase() === 'EX');
        if (i > 0) exp.set(a[1], Date.now() + Number(a[i + 1]) * 1000); else exp.delete(a[1]);
        return 'OK';
      }
      case 'DEL': { let n = 0; for (const k of a.slice(1)) if (live(k)) { data.delete(k); exp.delete(k); n++; } return n; }
      case 'INCR': { const v = (live(a[1]) ? Number(data.get(a[1])) : 0) + 1; data.set(a[1], String(v)); return v; }
      case 'EXPIRE': if (!live(a[1])) return 0; exp.set(a[1], Date.now() + Number(a[2]) * 1000); return 1;
      case 'HSETNX': { const h = hash(a[1]); if (h.has(a[2])) return 0; h.set(a[2], a[3]); return 1; }
      case 'HSET': { const h = hash(a[1]); for (let i = 2; i < a.length; i += 2) h.set(a[i], a[i + 1]); return (a.length - 2) / 2; }
      case 'HGET': { const h = hash(a[1]); return h.has(a[2]) ? h.get(a[2]) : null; }
      case 'HMGET': { const h = hash(a[1]); return a.slice(2).map(f => (h.has(f) ? h.get(f) : null)); }
      case 'HGETALL': { const out = []; for (const [k, v] of hash(a[1])) out.push(k, v); return out; }
      case 'HINCRBY': { const h = hash(a[1]); const v = Number(h.get(a[2]) || 0) + Number(a[3]); h.set(a[2], String(v)); return v; }
      case 'ZADD': {
        const z = zset(a[1]); let i = 2, nx = false;
        if (a[i].toUpperCase() === 'NX') { nx = true; i++; }
        if (nx && z.has(a[i + 1])) return 0;
        const had = z.has(a[i + 1]); z.set(a[i + 1], Number(a[i])); return had ? 0 : 1;
      }
      case 'ZCARD': return zset(a[1]).size;
      case 'ZREVRANK': { const s = zsorted(zset(a[1])); const i = s.findIndex(e => e[0] === a[2]); return i < 0 ? null : i; }
      case 'ZREVRANGE': {
        const s = zsorted(zset(a[1])), lo = Number(a[2]), hi = Number(a[3]) < 0 ? s.length - 1 : Number(a[3]);
        const out = []; for (const [m, sc] of s.slice(lo, hi + 1)) { out.push(m); if (a[4]) out.push(String(sc)); } return out;
      }
      default: throw new Error('fake redis: unsupported ' + c);
    }
  };
}
module.exports = { create };
