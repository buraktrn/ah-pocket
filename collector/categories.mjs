// Maps Blizzard's item class, subclass and slot to the in-game auction house menu.
const WEAPON = { 0: 'One-Handed/Axe', 4: 'One-Handed/Mace', 7: 'One-Handed/Sword', 13: 'One-Handed/Fist Weapon', 15: 'One-Handed/Dagger',
  1: 'Two-Handed/Axe', 5: 'Two-Handed/Mace', 8: 'Two-Handed/Sword', 6: 'Two-Handed/Polearm', 10: 'Two-Handed/Staff',
  2: 'Ranged/Bow', 3: 'Ranged/Gun', 18: 'Ranged/Crossbow', 19: 'Ranged/Wand', 16: 'Ranged/Thrown', 20: 'Fishing Pole' };
const ARMOR = { 1: 'Cloth', 2: 'Leather', 3: 'Mail', 4: 'Plate' };
const SLOT = { HEAD: 'Head', SHOULDER: 'Shoulder', CHEST: 'Chest', ROBE: 'Chest', WAIST: 'Waist', LEGS: 'Legs', FEET: 'Feet', WRIST: 'Wrist', HAND: 'Hands' };
const EXTRA = { NECK: 'Neck', FINGER: 'Ring', TRINKET: 'Trinket', CLOAK: 'Cloak', HOLDABLE: 'Held In Off-hand', BODY: 'Shirt', TABARD: 'Tabard' };

export function category(it) {
  const c = it.item_class || {}, s = it.item_subclass || {}, slot = it.inventory_type?.type;
  if (c.id === 2) return 'Weapon/' + (WEAPON[s.id] || 'Miscellaneous');
  if (c.id === 4) {
    if (s.id === 6) return 'Armor/Shield';
    if (EXTRA[slot]) return 'Armor/' + EXTRA[slot];
    return ARMOR[s.id] ? `Armor/${ARMOR[s.id]}/${SLOT[slot] || 'Other'}` : 'Armor/Miscellaneous';
  }
  const top = (c.name || 'Miscellaneous').replaceAll('/', ' & '), sub = (s.name || '').replaceAll('/', ' & ');
  return sub && sub !== top ? `${top}/${sub}` : top;
}
