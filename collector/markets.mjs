// Auction houses to collect. House IDs are the same in every region.
export const REGIONS = ['eu', 'us'];
export const RULESET_ID = 2; // any valid ruleset returns every house
const table = {
  Normal: [114, 111, 117], PvP: [113, 110, 116], RP: [120, 119, 121], 'RP PvP': [124, 123, 125], Hardcore: [115, 112, 118],
};
const FACTIONS = ['Horde', 'Alliance', 'Blackwater'];
export const HOUSES = Object.entries(table).flatMap(([ruleset, ids]) => ids.map((house, i) => ({ house, ruleset, faction: FACTIONS[i] })));
