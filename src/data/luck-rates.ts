/**
 * The drop rates come from the OSRS Wiki, for everything in the game, by
 * scripts/update-drop-sources.mjs. A new bingo needs nothing here. This is only
 * for where the Wiki's number isn't the chance of one player per kill.
 */

const same = (value: number, names: string[]): [string, number][] =>
  names.map((name) => [name, value]);

/**
 * What one normal run is worth, for content where it depends on the team or how
 * well it went, which nobody keeps. From the example runs in the Wiki's money
 * making guides. Multiplies the Wiki's rate; per hiscores boss when a harder
 * mode is counted apart.
 */
export const NORMAL_RUN: Record<string, Record<string, number>> = {
  // 1% per 8,676 points: 33,000 in a normal raid, 62,000 in challenge mode.
  "Chambers of Xeric": {
    chambers_of_xeric: 33_000 / 867_580,
    chambers_of_xeric_challenge_mode: 62_000 / 867_580,
  },
  // Three people, no deaths.
  "Theatre of Blood": {
    theatre_of_blood: 1 / 9.1 / 3,
    theatre_of_blood_hard_mode: 1 / 7.7 / 3,
  },
  // Raid level 300 for expert. The same run at level 200 for the rest. The guide
  // is for one person; with three there's 2.8 times the health to share.
  "Tombs of Amascut": {
    tombs_of_amascut: ((1 / 32.5) * 2.8) / 3,
    tombs_of_amascut_expert: ((1 / 22.5) * 2.8) / 3,
  },
  // Three people, no deaths.
  "Fractured Archive": { the_fractured_archive: 1 / 12.5 / 3 },
  // Five people.
  Nex: { nex: 1 / 5 },
  "The Nightmare": { nightmare: 1 / 5 },
};

/** Counted as if done alone, which isn't always so. */
export const OFTEN_IN_GROUPS = new Set([
  "General Graardor",
  "Kree'arra",
  "Commander Zilyana",
  "K'ril Tsutsaroth",
  "Callisto",
  "Vet'ion",
  "Venenatis",
  "Yama",
  "The Hueycoatl",
  "Corporeal Beast",
  "Branda the Fire Queen",
  "Eldric the Ice King",
]);

/** Fixed corrections: these are no guess. */
export const PER_KILL = new Map<string, number>([
  // The Wiki's rate is per roll; this is the average number of rolls.
  ["Clue Scroll (Beginner)", 2],
  ["Clue Scroll (Easy)", 3],
  ["Clue Scroll (Medium)", 4],
  ["Clue Scroll (Hard)", 5],
  ["Clue Scroll (Elite)", 5],
  ["Clue Scroll (Master)", 6],
  // One in a hundred Sires drops an unsired.
  ["Unsired", 1 / 100],
  // Either one of the two can be looted, not both.
  ...same(1 / 2, ["Branda the Fire Queen", "Eldric the Ice King"]),
]);

/** Where the Wiki's rate is for any one of these items, not for each. */
export const PER_ITEM = new Map<number, number>(
  [
    [29790, 29792, 29794], // the noxious halberd
    [13274, 13275, 13276], // the abyssal bludgeon
  ].flatMap((ids) => ids.map((id): [number, number] => [id, 1 / ids.length])),
);

/** Counts for a tile, but the Wiki has no rate for it. */
export const NO_KNOWN_RATE = new Set([
  1635, // Gold ring, from the Desert Treasure II bosses
]);

/** The hiscores count these, but a kill says nothing about the chance: it
 * depends on how far you got, your points or your share. */
export const NO_FIXED_CHANCE = new Set([
  "Doom of Mokhaiotl",
  "Zalcano",
  "Reward cart (Wintertodt)",
  "Reward pool (Tempoross)",
  "Casket (Tempoross)",
]);
