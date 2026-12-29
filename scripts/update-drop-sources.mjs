// Rebuilds src/data/drop-sources.ts: what drops which item, by the name
// RuneLite gives the plugin. Run it after a game update that adds drops:
//
//   node scripts/update-drop-sources.mjs
//
// A monster goes by its name in the game, which the OSRS Wiki has. A chest has
// no name in the game: RuneLite's loot tracker made one up, so those are copied
// from its code into LOOT_PAGES below (LootTrackerPlugin.java, on GitHub).
//
// Saved as a file instead of asked for live, so nobody's visit costs the Wiki
// a request and the bingo page doesn't depend on it.
import { writeFileSync } from "node:fs";

const HEADERS = { "User-Agent": "osrs-clan-site drop-sources script" };

/** Wiki page -> RuneLite's name, for loot that isn't dropped by a monster. */
const LOOT_PAGES = {
  "Chest (Barrows)": ["Barrows"],
  "Ancient chest": ["Chambers of Xeric"],
  "Monumental chest": ["Theatre of Blood"],
  "Chest (Tombs of Amascut)": ["Tombs of Amascut"],
  "Chest (The Fractured Archive)": ["Fractured Archive"],
  "Rewards Chest (Fortis Colosseum)": ["Fortis Colosseum"],
  "Lunar Chest": ["Lunar Chest"],
  // Reported under the boss, not the chest (the Dink plugin relies on it too).
  "Reward Chest (The Gauntlet)": ["Crystalline Hunllef", "Corrupted Hunllef"],
  // RuneLite only takes loot from Dusk, the last of the two to die.
  "Grotesque Guardians": ["Dusk"],
  Unsired: ["Unsired"],
  "Reward Cart": ["Reward cart (Wintertodt)"],
  "Reward pool": ["Reward pool (Tempoross)"],
  "Casket (Reward pool)": ["Casket (Tempoross)"],
  "Rewards Guardian": ["Guardians of the Rift"],
  "Reward casket (beginner)": ["Clue Scroll (Beginner)"],
  "Reward casket (easy)": ["Clue Scroll (Easy)"],
  "Reward casket (medium)": ["Clue Scroll (Medium)"],
  "Reward casket (hard)": ["Clue Scroll (Hard)"],
  "Reward casket (elite)": ["Clue Scroll (Elite)"],
  "Reward casket (master)": ["Clue Scroll (Master)"],
  "Brimstone chest": ["Brimstone Chest"],
  "Crystal chest": ["Crystal Chest"],
  "Elven Crystal Chest": ["Elven Crystal Chest"],
  "Larran's big chest": ["Larran's big chest"],
  "Larran's small chest": ["Larran's small chest"],
  "Grubby Chest": ["Grubby Chest"],
  "Dark Chest": ["Dark Chest"],
  "Muddy chest": ["Muddy Chest"],
  "Chest (moon key)": ["Chest (Moon key)"],
  "Chest (Ancient Vault)": ["Chest (Ancient Vault)"],
  "Chest (Aldarin Villas)": ["Chest (Aldarin Villas)"],
  "Chest (Isle of Souls Dungeon)": ["Isle of Souls Chest"],
  "Chest (Rogues' Castle)": ["Rogues' Chest"],
  "Zombie Pirate's Locker": ["Zombie Pirate's Locker"],
  "Hallowed sack": ["Hallowed Sack"],
  "Fishing Trawler": ["Fishing Trawler"],
  "Drift net fishing": ["Drift Net"],
  Herbiboar: ["Herbiboar"],
  "Spoils of War": ["Spoils of war"],
  "Seed pack": ["Seed pack"],
  "Barbarian Assault/Gambles": ["Barbarian Assault high gamble"],
};
/** RuneLite uses the Wiki's own names for these. */
const SAME_NAME = / (salvage|impling jar)$/;

/** Versions of a monster that aren't in the normal game. */
const NOT_IN_GAME =
  /\((Echo|Deadman|Nightmare Zone|PvM Arena|Realm of Memories|unused)\)$/;

/** An item this many things drop (coins, runes) says nothing about a tile. */
const MAX_SOURCES_PER_ITEM = 20;

const ROWS_PER_REQUEST = 5000;

async function getJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res.json();
}

/** Every row of one of the Wiki's tables. */
async function readTable(name, fields) {
  const select = fields.map((f) => `'${f}'`).join(",");
  const rows = [];
  for (;;) {
    const query = `bucket('${name}').select(${select}).limit(${ROWS_PER_REQUEST}).offset(${rows.length}).run()`;
    const params = new URLSearchParams({ action: "bucket", format: "json", query });
    const data = await getJson(`https://oldschool.runescape.wiki/api.php?${params}`);
    if (data.error) throw new Error(`Wiki: ${JSON.stringify(data.error)}`);
    rows.push(...data.bucket);
    if (data.bucket.length < ROWS_PER_REQUEST) return rows;
  }
}

/** Without the Wiki's own "(hard)" or "(Chambers of Xeric)" behind it. */
const gameName = (name) =>
  (name ?? "")
    .replace(/<.*$/, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();

const namesByPage = new Map();
for (const { page_name: page, name } of await readTable("infobox_monster", ["page_name", "name"])) {
  if (NOT_IN_GAME.test(page) || !gameName(name)) continue;
  namesByPage.set(page, (namesByPage.get(page) ?? new Set()).add(gameName(name)));
}

function sourcesOf(page) {
  if (LOOT_PAGES[page]) return LOOT_PAGES[page];
  if (SAME_NAME.test(page)) return [page];
  const names = [...(namesByPage.get(page) ?? [])];
  // Some pages also list a disguise, like the kraken's "Whirlpool".
  const own = names.filter((n) => n === gameName(page));
  // One name for all twelve; the site sends the plugin the separate ones.
  return (own.length > 0 ? own : names).map((n) =>
    n.startsWith("Revenant ") ? "Revenants" : n,
  );
}

const sourcesByItem = new Map();
const pageBySource = new Map();
for (const { page_name: page, item_name: item } of await readTable("dropsline", ["page_name", "item_name"])) {
  for (const source of sourcesOf(page)) {
    if (!pageBySource.has(source) || page === source) pageBySource.set(source, page);
    sourcesByItem.set(item, (sourcesByItem.get(item) ?? new Set()).add(source));
  }
}

const sources = [...new Set([...sourcesByItem.values()].flatMap((s) => [...s]))].sort((a, b) =>
  a.localeCompare(b),
);
const indexOf = new Map(sources.map((s, i) => [s, i]));

const itemNames = await getJson("https://static.runelite.net/cache/item/names.json");
const items = {};
for (const [id, name] of Object.entries(itemNames)) {
  const found = sourcesByItem.get(name);
  if (!found) continue;
  items[id] =
    found.size <= MAX_SOURCES_PER_ITEM ? [...found].map((s) => indexOf.get(s)) : [];
}

/** The Wiki's small picture of each page, by page name. */
async function readPictures(pages) {
  const pictures = new Map();
  for (let i = 0; i < pages.length; i += 50) {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      redirects: "1",
      prop: "pageimages",
      piprop: "thumbnail",
      pithumbsize: "40",
      pilimit: "50",
      titles: pages.slice(i, i + 50).join("|"),
    });
    const { query } = await getJson(`https://oldschool.runescape.wiki/api.php?${params}`);
    const asked = new Map((query.redirects ?? []).map((r) => [r.to, r.from]));
    for (const { title, thumbnail } of query.pages) {
      if (!thumbnail) continue;
      // "40px-Tekton.png", or just the file when it's that small already.
      const file = decodeURIComponent(new URL(thumbnail.source).pathname.split("/").pop());
      pictures.set(title, file);
      if (asked.has(title)) pictures.set(asked.get(title), file);
    }
  }
  return pictures;
}

const pictureByPage = await readPictures([...new Set(sources.map((s) => pageBySource.get(s)))]);
const pictures = sources.map((s) => pictureByPage.get(pageBySource.get(s)) ?? "");
const noPicture = sources.filter((_, i) => !pictures[i]);
if (noPicture.length > 0) console.warn(`No picture for: ${noPicture.join(", ")}`);

const unused = Object.values(LOOT_PAGES).flat().filter((s) => !indexOf.has(s));
if (unused.length > 0) console.warn(`No drops found for: ${unused.join(", ")}`);

// A .ts file rather than .json, because the api functions read it too.
writeFileSync(
  new URL("../src/data/drop-sources.ts", import.meta.url),
  `// Made by scripts/update-drop-sources.mjs, don't edit by hand.
export interface DropData {
  /** Everything that drops something, by the name RuneLite gives the plugin. */
  sources: string[];
  /** The Wiki's picture file of each source, "" when it has none. */
  pictures: string[];
  /** Item id -> what drops it, as positions in \`sources\`. Empty when that's
   * too much to list. An item that isn't here has no known source. */
  items: Record<string, number[]>;
}

const dropData: DropData = ${JSON.stringify({ sources, pictures, items })};
export default dropData;
`,
);
console.log(`${sources.length} sources, ${Object.keys(items).length} items`);
