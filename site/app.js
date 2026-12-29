import T from './strings/en.js';
const PAGE = 100, G = 10000;
const $ = i => document.getElementById(i);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const norm = s => s.replace(/[İIı]/g, 'i').toLowerCase().trim();
const DEF = { cat: '', q: '', lo: '', hi: '', rar: '0', sort: 'price', dir: 1 };
let st = { ...DEF }, DATA = [], KIDS = {}, shown = PAGE, rows = [], updated = null;
let market = null; // { id, region, faction, ruleset }
try { st = { ...DEF, ...JSON.parse(localStorage.getItem('ah')) }; market = JSON.parse(localStorage.getItem('market')); } catch {}
const under = (c, p) => !p || c === p || c.startsWith(p + '/');
const kids = p => KIDS[p] || [];

function coin(c) {
  const p = [[Math.floor(c / G).toLocaleString('en'), 'g'], [Math.floor(c % G / 100), 's'], [c % 100, 'c']].filter(x => x[0] && x[0] !== '0');
  return '<span class="coin">' + p.map(x => `<i class="${x[1]}">${x[0]}${x[1]}</i>`).join('') + '</span>';
}
const lvl = d => d.lv === null ? T.lvlUnknown : d.lv ? T.lvl(d.lv) : T.noLvl;
const icon = d => `<span class="ic q${d.q}">${/^https:/.test(d.icon) ? `<img src="${esc(d.icon)}" alt="" loading="lazy" width="42" height="42">` : '?'}</span>`;

const ORDER = ['Weapon', 'Armor', 'Container', 'Consumable', 'Trade Goods', 'Tradeskill', 'Projectile', 'Quiver', 'Recipe', 'One-Handed', 'Two-Handed', 'Ranged', 'Cloth', 'Leather', 'Mail', 'Plate', 'Unidentified'];
const rank = c => { const k = ORDER.indexOf(c.split('/').pop()); return k < 0 ? 12.5 : k; };
function load(json) {
  const items = json.items.map(([item, name, cat, q, lv, icon, suffix = ''], id) => ({ id, item, suffix, name, key: norm(name), cat, q, lv, icon }));
  for (const it of items) Object.assign(it, { rows: [], qty: 0, count: 0, price: 0 });
  for (const [i, price, qty, bid, t, n] of json.rows) { const it = items[i]; it.rows.push({ price, qty, bid, t }); it.qty += qty; it.count += n; if (price && (!it.price || price < it.price)) it.price = price; }
  DATA = items; // one entry per item and suffix; its price is the cheapest buyout
  updated = new Date(json.updated); KIDS = {};
  const seen = new Set();
  for (const { cat } of items) { let p = ''; for (const part of cat.split('/')) { const c = p ? p + '/' + part : part; if (!seen.has(c)) { seen.add(c); (KIDS[p] ||= []).push(c); } p = c; } }
  for (const p in KIDS) KIDS[p].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  if (st.cat && !seen.has(st.cat)) st.cat = '';
  if (!T.sort[st.sort]) st.sort = 'price';
}

function draw() {
  const words = norm(st.q).split(/\s+/), lo = parseInt(st.lo) || 0, hi = parseInt(st.hi) || 0, counts = {};
  const hits = DATA.filter(d => words.every(w => d.key.includes(w)) && d.q >= +st.rar && (!lo || (d.lv !== null && d.lv >= lo)) && (!hi || (d.lv !== null && d.lv <= hi)));
  for (const d of hits) { let p = ''; for (const part of d.cat.split('/')) { p = p ? p + '/' + part : part; counts[p] = (counts[p] || 0) + 1; } }
  // Bid-only items and unknown levels always go last.
  const missing = d => st.sort === 'price' ? !d.price : st.sort === 'lv' && d.lv === null;
  rows = hits.filter(d => under(d.cat, st.cat)).sort((a, b) => missing(a) - missing(b)
    || st.dir * (st.sort === 'name' ? (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) : a[st.sort] - b[st.sort]) || a.price - b.price);
  shown = PAGE;
  const walk = p => kids(p).flatMap(c => [c, ...(under(st.cat, c) ? walk(c) : [])]);
  $('tree').innerHTML = ['', ...walk('')].map(c => { const on = c === st.cat, d = c ? c.split('/').length - 1 : 0;
    return `<button class="d${d}${on ? ' on' : ''}" data-c="${esc(c)}"${on ? ' aria-current="true"' : ''}>${esc(c.split('/').pop() || T.allItems)}<small>${(c ? counts[c] || 0 : hits.length).toLocaleString('en')}</small></button>`; }).join('')
    + `<button id="done">${T.show(T.items(rows.length))}</button>`;
  $('crumb').textContent = st.cat ? st.cat.split('/').join(' › ') : T.allItems;
  $('sort').innerHTML = Object.entries(T.sort).map(([k, n]) => { const on = st.sort === k; return `<button data-s="${k}" class="${on ? 'on' : ''}" aria-pressed="${on}">${n}${on ? (st.dir > 0 ? ' ↑' : ' ↓') : ''}</button>`; }).join('');
  $('count').textContent = T.items(rows.length);
  list();
  try { localStorage.setItem('ah', JSON.stringify(st)); } catch {}
}
function list() {
  $('list').innerHTML = rows.slice(0, shown).map(d => `<li><button class="card" data-i="${d.id}">${icon(d)}<span><span class="nm q${d.q}">${esc(d.name)}</span><small>${lvl(d)} · ${T.available(d.qty)}</small></span><span class="pr">${d.price ? coin(d.price) : T.bidOnly}<small>${d.qty > d.count ? T.each : ''}</small></span></button></li>`).join('') || `<li class="none">${T.none}</li>`;
  $('more').hidden = rows.length <= shown;
}
function head() {
  $('upd').textContent = updated ? updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '–';
  $('note').textContent = T.stale; $('note').hidden = !updated || Date.now() - updated < 3 * 36e5;
}
function fields() { for (const k of ['q', 'lo', 'hi', 'rar']) $(k).value = st[k]; }

const nav = v => document.body.classList.toggle('nav', v);
$('open').onclick = () => nav(true); $('shade').onclick = () => nav(false);
addEventListener('keydown', e => e.key === 'Escape' && nav(false));
$('tree').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'done') return nav(false);
  st.cat = b.dataset.c; const y = $('tree').scrollTop; draw(); $('tree').scrollTop = y; if (st.cat && !kids(st.cat).length) nav(false); };
$('sort').onclick = e => { const s = e.target.closest('button')?.dataset.s; if (!s) return; st.dir = st.sort === s ? -st.dir : 1; st.sort = s; draw(); };
let wait;
for (const k of ['q', 'lo', 'hi', 'rar']) $(k).addEventListener('input', e => { if (k === 'lo' || k === 'hi') e.target.value = e.target.value.replace(/\D/g, ''); st[k] = e.target.value; clearTimeout(wait); wait = setTimeout(draw, 150); });
$('clear').onclick = () => { Object.assign(st, { q: '', lo: '', hi: '', rar: '0' }); fields(); draw(); };
// Back to top, shown after about one screen of scrolling.
const topButton = () => $('top').classList.toggle('on', scrollY > innerHeight * .8);
addEventListener('scroll', topButton, { passive: true });
$('top').onclick = () => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
$('more').onclick = () => { shown += PAGE; list(); };
$('list').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'retry') return refresh();
  showStats(DATA[+b.dataset.i]); };
function showSales(d) {
  viewing = null;
  const L = [...d.rows].sort((a, z) => !a.price - !z.price || a.price - z.price || a.t - z.t), bids = L.some(l => l.bid);
  $('det').innerHTML = `<h2 class="q${d.q}">${esc(d.name)}</h2><p>${T.rarities[d.q]} · ${esc(d.cat.split('/').join(' › '))} · ${lvl(d)}</p><p>${T.listings(d.count)} · ${T.available(d.qty)}${L.length > 50 ? '. ' + T.cheapest(50) : ''}</p><table><tr><th>${T.qty}</th><th>${T.timeLeft}</th>${bids ? `<th>${T.bid}</th>` : ''}<th>${T.buyout}</th></tr>${L.slice(0, 50).map(l => `<tr><td>${l.qty.toLocaleString('en')}</td><td>${T.time[l.t]}</td>${bids ? `<td>${l.bid ? coin(l.bid) : '–'}</td>` : ''}<td>${l.price ? coin(l.price) : '–'}</td></tr>`).join('')}</table><button id="swap" data-stats="${d.id}">${T.showStats}</button>`;
  openDialog();
}
function openDialog() { if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; }

// ---- Item stats ----
const SHARDS = 64, shards = {}; // same number as in collector/collect.mjs
const getStats = item => { const k = item % SHARDS;
  return shards[k] ||= fetch(`data/stats/${k}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { delete shards[k]; throw e; }); };
let viewing = null; // ignore an answer that arrives after another item was opened
async function showStats(d) {
  viewing = d;
  const frame = body => { $('det').innerHTML = `<h2 class="q${d.q}">${esc(d.name)}</h2><div class="tip">${body}</div><button id="swap" data-i="${d.id}">${T.showSales}${d.price ? ' · ' + coin(d.price) : ''}</button>`; openDialog(); };
  frame(esc(T.loading));
  let s; try { s = (await getStats(d.item))[d.item]; } catch { if (viewing === d && $('dlg').open) frame(esc(T.failed)); return; }
  if (viewing !== d || !$('dlg').open) return;
  if (!s) return frame(esc(T.noStats));
  const line = c => x => { const [l, r] = [x].flat(); return `<div class="${c}"><span>${esc(l)}</span>${r ? `<span>${esc(r)}</span>` : ''}</div>`; };
  const v = s.v?.[d.suffix] || null, part = (k, c, from = s) => (from?.[k] || []).map(line(c)).join('');
  frame(part('h', '') + part('w', '', v?.w ? v : s) + part('a', '') + part('a', 'up', v) + part('r', 'req') + part('g', 'up')
    + (d.suffix && !v ? line('note')(T.suffixNote(d.suffix)) : '') + (s.n ? line('note')(T.classicNote) : ''));
}
$('det').onclick = e => { const b = e.target.closest('#swap'); if (b) b.dataset.stats ? showStats(DATA[+b.dataset.stats]) : showSales(DATA[+b.dataset.i]); };
$('dlg').addEventListener('close', () => { viewing = null; });
$('x').onclick = () => $('dlg').close(); $('dlg').onclick = e => e.target === $('dlg') && $('dlg').close();

for (const e of document.querySelectorAll('[data-t]')) e.textContent = T[e.dataset.t];
for (const e of document.querySelectorAll('[data-l]')) { e.ariaLabel = T[e.dataset.l]; if ('placeholder' in e) e.placeholder = T[e.dataset.l]; }
$('rar').innerHTML = `<option value="0">${T.anyRarity}</option>` + T.rarities.map((n, i) => i ? `<option value="${i}">${i < 5 ? T.andAbove(n) : n}</option>` : '').join('');
fields();

// ---- Region, faction and ruleset picker ----
const STEPS = ['region', 'faction', 'ruleset'];
let markets = [], sel = {};
const fits = n => markets.filter(m => STEPS.slice(0, n).every(s => m[s] === sel[s]));
function steps() {
  // A choice that does not exist under the ones above it is cleared.
  STEPS.forEach((s, n) => { if (!fits(n).some(m => m[s] === sel[s])) sel[s] = undefined; });
  $('steps').innerHTML = STEPS.map((s, n) => {
    if (STEPS.slice(0, n).some(x => !sel[x])) return '';
    const opts = [...new Set(fits(n).map(m => m[s]))];
    return `<h3>${T[s]}</h3><div class="opts">${opts.map(o => { const m = s === 'ruleset' && fits(n).find(x => x[s] === o);
      return `<button type="button" data-k="${s}" data-v="${esc(o)}" aria-pressed="${sel[s] === o}">${esc(s === 'region' ? T.regions[o] || o.toUpperCase() : o)}${m ? `<small>${T.count(m.listings)}</small>` : o === 'Blackwater' ? `<small>${T.neutral}</small>` : ''}</button>`; }).join('')}</div>`;
  }).join('');
  $('go').disabled = !STEPS.every(s => sel[s]);
}
function picking(on) { $('pick').hidden = !on; document.body.classList.toggle('picking', on); document.querySelector('main').inert = on; document.querySelector('header').inert = on; }
async function openPicker() {
  sel = { ...market }; $('back').hidden = !market; $('go').disabled = true; picking(true);
  $('steps').innerHTML = `<p>${T.loading}</p>`;
  try {
    const r = await fetch('data/markets.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    markets = await r.json(); steps();
  } catch { $('steps').innerHTML = `<p>${T.failed}</p><button type="button" id="again">${T.retry}</button>`; }
}
$('steps').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'again') return openPicker();
  sel[b.dataset.k] = b.dataset.v; steps(); $('steps').querySelector(`[data-k="${b.dataset.k}"][aria-pressed=true]`)?.focus({ preventScroll: true }); $('go').scrollIntoView({ block: 'nearest' }); };
$('pick').firstElementChild.onsubmit = e => { e.preventDefault(); const m = fits(3)[0]; if (!m) return;
  const changed = m.id !== market?.id; market = { id: m.id, region: m.region, faction: m.faction, ruleset: m.ruleset };
  try { localStorage.setItem('market', JSON.stringify(market)); } catch {}
  picking(false); if (changed) { DATA = []; rows = []; updated = null; $('count').textContent = ''; $('more').hidden = true; } title(); refresh(); };
$('back').onclick = () => picking(false);
$('market').onclick = openPicker;
function title() { const b = $('market'); b.textContent = [market.region.toUpperCase(), market.faction, market.ruleset].join(' · '); b.ariaLabel = `${b.textContent}. ${T.change}`; }

let last = 0;
async function refresh() {
  const id = market.id; // ignore the answer if the market changed meanwhile
  if (!DATA.length) { $('list').innerHTML = `<li class="none">${T.loading}</li>`; head(); }
  try {
    const r = await fetch(`data/${id}.json`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    const json = await r.json(); if (id !== market.id) return;
    last = Date.now();
    if (+new Date(json.updated) !== +updated) { load(json); draw(); }
  } catch { if (id === market.id && !DATA.length) $('list').innerHTML = `<li class="none">${T.failed}<br><button id="retry">${T.retry}</button></li>`; }
  head();
}
// Reopening the app from the Home Screen checks for a newer snapshot.
document.addEventListener('visibilitychange', () => !document.hidden && market && $('pick').hidden && Date.now() - last > 5 * 6e4 && refresh());
if (market?.id) { title(); refresh(); } else { market = null; openPicker(); }
