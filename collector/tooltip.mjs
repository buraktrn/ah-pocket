// Turns item data into tooltip lines. Base stats come from Blizzard; suffix bonuses and items missing
// from Blizzard's Forever data come from item-stats.json (see its "source" field).
import { readFileSync } from 'node:fs';
const { items: ITEMS, suffixes: SUFFIXES } = JSON.parse(readFileSync(new URL('./item-stats.json', import.meta.url), 'utf8'));

const PLUS = { 0: 'Strength', 1: 'Agility', 2: 'Stamina', 3: 'Intellect', 13: 'Spirit', 28: 'Armor', 32: 'Arcane Resistance', 33: 'Fire Resistance', 34: 'Frost Resistance',
  35: 'Nature Resistance', 36: 'Shadow Resistance', 6: 'Arcane Damage', 7: 'Fire Damage', 8: 'Frost Damage', 9: 'Holy Damage', 10: 'Nature Damage', 11: 'Shadow Damage',
  12: 'Spell Piercing', 14: 'Attack Power', 15: 'Ranged Attack Power', 16: 'Attack Power in feral forms', 20: 'Armor Penetration', 22: 'Defense', 24: 'Block Value',
  29: 'Health', 30: 'Mana', 31: 'Mana per 5 sec', 37: 'Weapon Damage', 39: 'Health per 5 sec', 4: 'Healing', 5: 'Spell Damage' };
// Ratings are shown as a percentage: this many points give 1%.
const RATING = { 17: ['Hit', 10], 18: ['Crit', 14], 19: ['Haste', 10], 21: ['Expertise', 10], 23: ['Block Chance', 5], 25: ['Dodge', 12], 26: ['Parry', 15] };
const ORDER = [0, 1, 2, 3, 13, 28, 32, 33, 34, 35, 36, 14, 15, 16, 5, 4, 6, 7, 8, 9, 10, 11, 17, 18, 19, 21, 22, 25, 26, 23, 24, 12, 20, 37, 29, 30, 31, 39];
const sign = n => (n < 0 ? '' : '+') + n;

function bonuses(stats) {
  const s = { ...stats }, out = [];
  if (s[14] && s[14] === s[15]) delete s[15]; // attack power covers ranged attack power
  const both = s[4] && s[4] === s[5];
  if (both) delete s[4];
  for (const k of ORDER) {
    if (!s[k]) continue;
    if (RATING[k]) out.push(`${sign(Math.round(s[k] / RATING[k][1] * 10) / 10)}% ${RATING[k][0]}`);
    else out.push(`${sign(Math.round(s[k]))} ${k === 5 && both ? 'Spell Damage and Healing' : PLUS[k]}`);
  }
  return out;
}
const damage = (min, max, speed, school) => [[`${min} - ${max} ${school ? school + ' ' : ''}Damage`, `Speed ${speed.toFixed(2)}`], `(${((min + max) / 2 / speed).toFixed(1)} damage per second)`];
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v?.length));
const str = x => x && String(x).replace(/\r\n?/g, '\n').trim();

// Blizzard's preview_item, reduced to the lines the game shows.
export function preview(it) {
  const p = it.preview_item || {}, q = p.requirements || {}, w = p.weapon || {}, stats = p.stats || [];
  const text = s => str(s.display?.display_string);
  const slot = it.inventory_type?.type === 'NON_EQUIP' ? '' : str(p.inventory_type?.name || it.inventory_type?.name);
  const kind = [2, 4].includes(it.item_class?.id) && it.item_subclass?.name !== 'Miscellaneous' ? str(it.item_subclass?.name) : '';
  return clean({
    h: [str(p.binding?.name), str(p.unique_equipped), slot || kind ? [slot || '', kind || ''] : '', str(p.container_slots?.display_string)].filter(Boolean),
    w: w.damage ? [[str(w.damage.display_string), str(w.attack_speed?.display_string) || ''], ...(w.additional_damage || []).map(d => str(d.display_string)), str(w.dps?.display_string)].filter(Boolean) : [],
    a: [str(p.armor?.display?.display_string), str(p.shield_block?.display?.display_string), ...stats.filter(s => !s.is_equip_bonus).map(text)].filter(Boolean),
    g: [...stats.filter(s => s.is_equip_bonus).map(text), ...(p.spells || []).map(s => str(s.description))].filter(Boolean),
    r: [str(p.durability?.display_string), ...['level', 'skill', 'playable_classes', 'playable_races', 'reputation', 'ability', 'faction', 'holiday'].map(k => str(q[k]?.display_string)),
      str(p.recipe?.reagents_display_string)].filter(Boolean),
  });
}

function fallback(f) {
  const s = { ...f.s }, armor = s[27]; delete s[27]; delete s[38];
  return clean({ h: [f.b, f.y.some(Boolean) && f.y].filter(Boolean), w: f.w ? damage(...f.w) : [], a: [...(armor ? [`${Math.round(armor)} Armor`] : []), ...bonuses(s)], r: f.l ? [`Requires Level ${f.l}`] : [] });
}

// source: 0 = Forever, 1 = Classic Era, 2 = retail. n marks lines that may differ in Forever.
export function base(id, cached) {
  const f = ITEMS[id], t = cached?.t;
  if (t && cached.s === 0) return f?.w && !t.w ? { ...t, w: damage(...f.w) } : t;
  if (f) {
    const out = fallback(f), use = cached?.s === 1 ? (t?.g || []).filter(x => !/^Equip:/i.test(x)) : [];
    return use.length ? { ...out, g: use, n: 1 } : out;
  }
  return t && cached.s === 1 ? { ...t, n: 1 } : null;
}

// What a random suffix adds: allocations per 10,000 of the item's random property points, rounded per stat.
export function suffixed(id, suffixId) {
  const f = ITEMS[id], x = SUFFIXES[suffixId];
  if (!f?.p || !x) return null;
  const s = {};
  for (const k in x.s) s[k] = Math.round(x.s[k] * f.p / 10000);
  const a = bonuses(s);
  if (x.d) a.push(`+${x.d}% Dodge`);
  // Some caster suffixes lower the weapon's own damage.
  return { a, ...(x.c && f.c && f.w ? { w: damage(f.c[0], f.c[1], f.w[2], f.w[3]) } : {}) };
}
