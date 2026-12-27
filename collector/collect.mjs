// Fetches one auction house from Blizzard's API and writes a compact JSON file for the site.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { category } from './categories.mjs';
import { suffix } from './suffixes.mjs';

const env = process.env;
const REGION = env.REGION || 'eu';
const HOUSE = Number(env.HOUSE_ID || 114); // 114 = Horde, Normal
const RULESET = Number(env.RULESET_ID || 2); // 2 = Normal
const OUT = env.OUT_DIR || '_site/data';
const CACHE = env.CACHE_FILE || '.cache/items.json';
const API = env.API_BASE || `https://${REGION}.api.blizzard.com`;
const OAUTH = env.OAUTH_URL || 'https://oauth.battle.net/token';
const DAY = 864e5, WORKERS = 12, LOOKUP_BUDGET = 15 * 60e3;
const sleep = ms => new Promise(r => setTimeout(r, ms));

if (!env.BLIZZARD_CLIENT_ID || !env.BLIZZARD_CLIENT_SECRET)
  throw new Error('BLIZZARD_CLIENT_ID and BLIZZARD_CLIENT_SECRET are missing. Add them as repository secrets.');

async function login() {
  const r = await fetch(OAUTH, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'client_credentials' }),
    headers: { Authorization: 'Basic ' + Buffer.from(`${env.BLIZZARD_CLIENT_ID.trim()}:${env.BLIZZARD_CLIENT_SECRET.trim()}`).toString('base64') },
  });
  if (!r.ok) throw new Error(`Login failed (${r.status}). Check the client ID and secret.`);
  return (await r.json()).access_token;
}
const token = await login();

// Returns { data, modified }, or null on 404.
async function get(path, ns) {
  for (let i = 0; ; i++) {
    let r;
    try {
      r = await fetch(`${API}${path}?namespace=${ns}-${REGION}&locale=en_US`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(120e3) });
      if (r.ok) return { data: await r.json(), modified: r.headers.get('last-modified') };
    } catch (e) { if (i >= 3) throw e; await sleep(1000 * 2 ** i); continue; }
    if (r.status === 404) return null;
    if (i >= 3 || (r.status !== 429 && r.status < 500)) throw new Error(`GET ${path} [${ns}] returned ${r.status}`);
    await sleep((Number(r.headers.get('retry-after')) || 2 ** i) * 1000);
  }
}

const base = `/data/wow/ruleset/${RULESET}/auctions/${HOUSE}`;
const house = await get(base, 'dynamic-forever');
if (!house) throw new Error(`Auction house ${HOUSE} was not found.`);
const goods = await get(`${base}/commodities`, 'dynamic-forever');
const raw = [...(house.data.auctions || []), ...(goods?.data.auctions || [])];
if (!raw.length) throw new Error('Blizzard returned no listings. Keeping the previous version online.');

// Many items are missing from the Forever item data, so fall back to Classic Era, then retail.
const SOURCES = ['static-forever', 'static-classic1x', 'static'];
const QUALITY = ['POOR', 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
let cache = {};
try { cache = JSON.parse(await readFile(CACHE, 'utf8')); } catch {}

async function lookup(id) {
  for (const [s, ns] of SOURCES.entries()) {
    const it = (await get(`/data/wow/item/${id}`, ns))?.data;
    if (!it) continue;
    const media = (await get(`/data/wow/media/item/${id}`, ns))?.data;
    return {
      n: it.name, c: category(it), q: Math.max(0, QUALITY.indexOf(it.quality?.type)),
      l: s === 2 ? null : it.required_level || 0, // retail levels differ, so show them as unknown
      i: media?.assets?.find(a => a.key === 'icon')?.value || '', f: Date.now(),
    };
  }
  return { miss: 1, f: Date.now() };
}

const ids = [...new Set(raw.map(a => a.item.id))];
// Refresh known items within 30 days (API terms) and retry missing ones every 3 days.
const queue = ids.filter(id => { const c = cache[id]; return !c || Date.now() - c.f > (c.miss ? 3 : 20 + id % 7) * DAY; });
const started = Date.now(); let failed = 0;
console.log(`${raw.length} listings, ${ids.length} items, ${queue.length} to look up`);
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (queue.length && Date.now() - started < LOOKUP_BUDGET) {
    const id = queue.pop();
    try { cache[id] = await lookup(id); } catch (e) { if (!failed++) console.warn(e.message); }
  }
}));
for (const id in cache) if (Date.now() - cache[id].f > 29 * DAY) delete cache[id];
await mkdir(CACHE.replace(/[^/]*$/, '') || '.', { recursive: true });
await writeFile(CACHE, JSON.stringify(cache));

const TIME = ['SHORT', 'MEDIUM', 'LONG', 'VERY_LONG'];
// One entry per item and suffix, so "of the Monkey" and "of the Bear" are priced separately.
const index = new Map(), items = [], other = new Map();
function entry({ id, bonus_lists }) {
  const end = suffix({ bonus_lists }), key = `${id}|${end}`;
  if (!end) for (const b of bonus_lists || []) other.set(b, (other.get(b) || 0) + 1);
  if (!index.has(key)) {
    const c = cache[id], tail = end && ' ' + end;
    index.set(key, items.length);
    items.push(c && !c.miss ? [id, c.n + tail, c.c, c.q, c.l, c.i] : [id, `Item #${id}${tail}`, 'Unidentified', 1, null, '']);
  }
  return index.get(key);
}
// [item index, unit price or 0 when bid only, total quantity, bid, time left, number of listings]
// Listings with the same item, price, bid and time left are merged to keep the file small.
const merged = new Map();
for (const a of raw) {
  const qty = a.quantity || 1, row = [entry(a.item), a.unit_price ?? Math.floor((a.buyout || 0) / qty), qty, a.bid || 0, Math.max(0, TIME.indexOf(a.time_left)), 1];
  const key = [row[0], row[1], row[3], row[4]].join(), same = merged.get(key);
  if (same) { same[2] += qty; same[5]++; } else merged.set(key, row);
}
const rows = [...merged.values()];
const updated = new Date(house.modified || Date.now()).toISOString();
await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/${REGION}-${HOUSE}.json`, JSON.stringify({ updated, items, rows }));

// Give the scripts a new address after each code change, so browsers do not keep an old copy.
if (env.GITHUB_SHA) {
  const v = `?v=${env.GITHUB_SHA.slice(0, 8)}`, site = `${OUT}/..`;
  for (const [file, name] of [['index.html', 'app.js'], ['app.js', './strings/en.js']])
    await writeFile(`${site}/${file}`, (await readFile(`${site}/${file}`, 'utf8')).replace(name, name + v));
}
const unknown = ids.filter(id => cache[id]?.miss || !cache[id]).length;
console.log(`Items by suffix: ${items.length}. Bonus IDs that are not a known suffix: ${[...other].sort((a, b) => b[1] - a[1]).slice(0, 15).map(x => x.join(' x')).join(', ') || 'none'}.`);
console.log(`Merged ${raw.length} listings into ${rows.length} rows.`);
console.log(`Done. Blizzard snapshot: ${updated}. Unidentified items: ${unknown}/${ids.length}. Failed lookups: ${failed}. Left for next run: ${queue.length}.`);
