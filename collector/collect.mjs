// Fetches every auction house from Blizzard's API and writes one compact JSON file per house for the site.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { category } from './categories.mjs';
import { suffix } from './suffixes.mjs';
import { preview, base as baseStats, suffixed } from './tooltip.mjs';
import { REGIONS, RULESET_ID, HOUSES } from './markets.mjs';

const env = process.env;
const OUT = env.OUT_DIR || '_site/data';
const CACHE = env.CACHE_FILE || '.cache/items.json';
const API = region => env.API_BASE || `https://${region}.api.blizzard.com`;
// The site that is online now, used when a house cannot be fetched.
const [owner, repo] = (env.GITHUB_REPOSITORY || '').split('/');
const LIVE = env.LIVE_URL || (repo ? `https://${owner}.github.io/${repo}/data` : '');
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
async function get(region, path, ns) {
  for (let i = 0; ; i++) {
    let r;
    try {
      r = await fetch(`${API(region)}${path}?namespace=${ns}-${region}&locale=en_US`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(120e3) });
      if (r.ok) return { data: await r.json(), modified: r.headers.get('last-modified') };
    } catch (e) { if (i >= 3) throw e; await sleep(1000 * 2 ** i); continue; }
    if (r.status === 404) return null;
    if (i >= 3 || (r.status !== 429 && r.status < 500)) throw new Error(`GET ${path} [${ns}-${region}] returned ${r.status}`);
    await sleep((Number(r.headers.get('retry-after')) || 2 ** i) * 1000);
  }
}

// Many items are missing from the Forever item data, so fall back to Classic Era, then retail.
const SOURCES = ['static-forever', 'static-classic1x', 'static'];
const QUALITY = ['POOR', 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
let cache = {};
try { cache = JSON.parse(await readFile(CACHE, 'utf8')); } catch {}

async function lookup(id) {
  for (const [s, ns] of SOURCES.entries()) {
    const it = (await get(REGIONS[0], `/data/wow/item/${id}`, ns))?.data;
    if (!it) continue;
    const media = (await get(REGIONS[0], `/data/wow/media/item/${id}`, ns))?.data;
    return {
      n: it.name, c: category(it), q: Math.max(0, QUALITY.indexOf(it.quality?.type)),
      l: s === 2 ? null : it.required_level || 0, // retail levels differ, so show them as unknown
      i: media?.assets?.find(a => a.key === 'icon')?.value || '', s, t: s < 2 ? preview(it) : 0, f: Date.now(),
    };
  }
  return { miss: 1, f: Date.now() };
}

// Refresh known items within 30 days (API terms) and retry missing ones every 3 days.
const stale = id => { const c = cache[id]; return !c || (!c.miss && c.t === undefined) || Date.now() - c.f > (c.miss ? 3 : 20 + id % 7) * DAY; };
const tried = new Set(), other = new Map();
const onSale = new Map(); // item ID -> Map of suffix name -> bonus ID
let budget = LOOKUP_BUDGET, failed = 0;
async function lookupAll(ids) {
  const queue = ids.filter(id => !tried.has(id) && stale(id)), started = Date.now();
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    while (queue.length && Date.now() - started < budget) {
      const id = queue.pop(); tried.add(id);
      try { cache[id] = await lookup(id); } catch (e) { if (!failed++) console.warn(e.message); }
    }
  }));
  budget -= Date.now() - started;
}

const TIME = ['SHORT', 'MEDIUM', 'LONG', 'VERY_LONG'];
async function collect(region, house) {
  const base = `/data/wow/ruleset/${RULESET_ID}/auctions/${house}`;
  const main = await get(region, base, 'dynamic-forever');
  const goods = main && await get(region, `${base}/commodities`, 'dynamic-forever');
  const raw = [...(main?.data.auctions || []), ...(goods?.data.auctions || [])];
  if (!raw.length) return null;
  await lookupAll([...new Set(raw.map(a => a.item.id))]);

  // One entry per item and suffix, so "of the Monkey" and "of the Bear" are priced separately.
  const index = new Map(), items = [];
  const entry = ({ id, bonus_lists }) => {
    const [end, bonus] = suffix({ bonus_lists }), key = `${id}|${end}`;
    if (!end) for (const b of bonus_lists || []) other.set(b, (other.get(b) || 0) + 1);
    if (!index.has(key)) {
      const c = cache[id], tail = end && ' ' + end, last = end ? [end] : [];
      if (!onSale.has(id)) onSale.set(id, new Map());
      if (end) onSale.get(id).set(end, bonus);
      index.set(key, items.length);
      items.push(c && !c.miss ? [id, c.n + tail, c.c, c.q, c.l, c.i, ...last] : [id, `Item #${id}${tail}`, 'Unidentified', 1, null, '', ...last]);
    }
    return index.get(key);
  };
  // [item index, unit price or 0 when bid only, total quantity, bid, time left, number of listings]
  // Listings with the same item, price, bid and time left are merged to keep the file small.
  const merged = new Map();
  for (const a of raw) {
    const qty = a.quantity || 1, row = [entry(a.item), a.unit_price ?? Math.floor((a.buyout || 0) / qty), qty, a.bid || 0, Math.max(0, TIME.indexOf(a.time_left)), 1];
    const key = [row[0], row[1], row[3], row[4]].join(), same = merged.get(key);
    if (same) { same[2] += qty; same[5]++; } else merged.set(key, row);
  }
  return { listings: raw.length, updated: new Date(main.modified || Date.now()).toISOString(), items, rows: [...merged.values()] };
}

// Keeps the version that is online now when Blizzard fails for one house.
async function previous(id) {
  if (!LIVE) return null;
  try {
    const r = await fetch(`${LIVE}/${id}.json`, { signal: AbortSignal.timeout(60e3) });
    const d = r.ok && await r.json();
    return d && { ...d, listings: d.rows.reduce((n, x) => n + x[5], 0) };
  } catch { return null; }
}

await mkdir(OUT, { recursive: true });
const markets = []; let fresh = 0;
for (const region of REGIONS) for (const { house, faction, ruleset } of HOUSES) {
  const id = `${region}-${house}`, name = `${id} ${faction} ${ruleset}`; let d;
  try { d = await collect(region, house); if (d) fresh++; } catch (e) { console.warn(`${name}: ${e.message}. Using the previous version.`); d = await previous(id); }
  if (!d) { console.log(`${name}: no listings`); continue; }
  const { listings, ...data } = d;
  await writeFile(`${OUT}/${id}.json`, JSON.stringify(data));
  markets.push({ id, region, faction, ruleset, listings });
  console.log(`${name}: ${listings} listings, ${data.items.length} items, ${data.rows.length} rows, snapshot ${data.updated}`);
}

for (const id in cache) if (Date.now() - cache[id].f > 29 * DAY) delete cache[id];
await mkdir(CACHE.replace(/[^/]*$/, '') || '.', { recursive: true });
await writeFile(CACHE, JSON.stringify(cache));
if (!fresh) throw new Error('No auction house could be fetched. Keeping the previous version online.');
await writeFile(`${OUT}/markets.json`, JSON.stringify(markets));

// Item stats, shared by all houses and split into small files so the app loads only what it opens.
const SHARDS = 64, shards = Array.from({ length: SHARDS }, () => ({}));
let withStats = 0;
for (const [id, ends] of onSale) {
  const c = cache[id], b = baseStats(id, c);
  if (!b || !Object.keys(b).length) continue;
  const v = Object.fromEntries([...ends].map(([name, bonus]) => [name, suffixed(id, bonus)]).filter(x => x[1]));
  shards[id % SHARDS][id] = Object.keys(v).length ? { ...b, v } : b; withStats++;
}
await mkdir(`${OUT}/stats`, { recursive: true });
await Promise.all(shards.map((s, k) => writeFile(`${OUT}/stats/${k}.json`, JSON.stringify(s))));
console.log(`Item stats: ${withStats} of ${onSale.size} items.`);

// Give the scripts a new address after each code change, so browsers do not keep an old copy.
if (env.GITHUB_SHA) {
  const v = `?v=${env.GITHUB_SHA.slice(0, 8)}`, site = `${OUT}/..`;
  for (const [file, name] of [['index.html', 'app.js'], ['app.js', './strings/en.js']])
    await writeFile(`${site}/${file}`, (await readFile(`${site}/${file}`, 'utf8')).replace(name, name + v));
}
console.log(`Bonus IDs that are not a known suffix: ${[...other].sort((a, b) => b[1] - a[1]).slice(0, 15).map(x => x.join(' x')).join(', ') || 'none'}.`);
console.log(`Done. ${markets.length} houses, ${tried.size} item lookups, ${failed} failed.`);
