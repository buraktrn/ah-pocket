// All interface text. To add a language, copy this file and translate the values.
export default {
  pickTitle: 'Choose your auction house', region: 'Region', faction: 'Faction', ruleset: 'Ruleset', showListings: 'Show listings', change: 'Change auction house',
  regions: { eu: 'Europe', us: 'Americas' }, neutral: 'Neutral', count: n => `${n < 1000 ? n : Math.round(n / 1000) + 'k'} listings`,
  updated: 'Last update', loading: 'Loading listings…', failed: 'Could not load the listings. Check your connection and try again.', retry: 'Try again',
  stale: 'Prices have not been refreshed for a few hours.', categories: 'Categories', closeCategories: 'Close categories', allItems: 'All items',
  search: 'Search items', minLvl: 'Min lvl', maxLvl: 'Max lvl', rarity: 'Rarity', reset: 'Reset', close: 'Close', more: 'Show more',
  rarities: ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'], anyRarity: 'All rarities', andAbove: n => `${n} and above`,
  time: ['Under 30m', '30m – 2h', '2 – 12h', '12 – 48h'], sort: { name: 'Name', lv: 'Level', qty: 'Quantity', price: 'Price' },
  items: n => `${n.toLocaleString('en')} ${n === 1 ? 'item' : 'items'}`, available: n => `${n.toLocaleString('en')} available`,
  listings: n => `${n.toLocaleString('en')} ${n === 1 ? 'listing' : 'listings'}`, show: s => `Show ${s}`,
  lvl: n => `Lvl ${n}`, noLvl: 'No level req.', lvlUnknown: 'Level unknown', each: 'each', bid: 'Bid', bidOnly: 'Bid only', none: 'No items match these filters. Widen the level range or tap Reset.',
  qty: 'Qty', timeLeft: 'Time left', buyout: 'Buyout', cheapest: n => `Showing the ${n} lowest prices`,
  showStats: 'Item stats', toTop: 'Back to top', showSales: 'Show listings', noStats: 'No stats are available for this item yet.', classicNote: 'Some lines come from Classic Era data and may differ in Forever.', suffixNote: s => `The bonuses ${s} are not known for this item.`,
  legal: 'Auction data from Blizzard Entertainment. Unofficial fan project, not affiliated with or endorsed by Blizzard Entertainment.',
};
