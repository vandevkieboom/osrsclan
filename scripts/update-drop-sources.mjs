// Rebuilds src/data/drop-sources.ts: what drops which item and how often, by
// the name RuneLite gives the plugin. And src/data/item-worth.ts: what a drop
// is worth when it can't be sold itself, like a vestige. Run it after a game update that adds drops:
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

/** Which half of a page with several versions is this source. */
const VERSION = {
  "Crystalline Hunllef": /^Regular$/,
  "Corrupted Hunllef": /^Corrupted$/,
};
/** Every wave gives another go at the same items, so those add up. */
const ALL_VERSIONS = new Set(["Fortis Colosseum"]);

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

/** "3/1,088" as a number; null for "Varies", "Rare" and so on. */
function toChance(rarity) {
  if (rarity === "Always") return 1;
  const m = String(rarity ?? "").replaceAll(",", "").match(/^~?([\d.]+)\/([\d.]+)$/);
  return m ? m[1] / m[2] : null;
}

const sourcesByItem = new Map();
const pageBySource = new Map();
/** item -> source (or page, if nothing we know) -> version -> chance per kill */
const chancesByItem = new Map();
const getOrAdd = (map, key, make) => {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
};
for (const row of await readTable("dropsline", ["page_name", "page_name_sub", "item_name", "drop_json"])) {
  const { page_name: page, item_name: item } = row;
  const version = (row.page_name_sub ?? "").split("#")[1] ?? "";
  const drop = JSON.parse(row.drop_json);
  const sources = sourcesOf(page);
  for (const source of sources) {
    if (!pageBySource.has(source) || page === source) pageBySource.set(source, page);
    getOrAdd(sourcesByItem, item, () => new Set()).add(source);
  }
  for (const source of sources.length > 0 ? sources : [page]) {
    if (VERSION[source] && !VERSION[source].test(version)) continue;
    const chance = toChance(drop.Rarity);
    if (chance === null) continue;
    const versions = getOrAdd(getOrAdd(chancesByItem, item, () => new Map()), source, () => new Map());
    // The same item twice in one table: two amounts of it, so two chances.
    const key = `${page}#${version}`;
    versions.set(key, (versions.get(key) ?? 0) + chance * (Number(drop.Rolls) || 1));
  }
}

/** One in how many kills; 0 when the Wiki doesn't say. */
function oneIn(item, source) {
  const versions = chancesByItem.get(item)?.get(source) ?? new Map();
  const chances = [...versions.values()];
  const normal = [...versions].find(([key]) => /#Normal\b/.test(key))?.[1];
  if (chances.length === 0) return 0;
  let chance;
  if (ALL_VERSIONS.has(source)) chance = chances.reduce((a, b) => a + b);
  // A harder version (awakened, a contract) is the exception.
  else chance = normal ?? Math.min(...chances);
  return Number((1 / Math.min(chance, 1)).toPrecision(5));
}

const sources = [...new Set([...sourcesByItem.values()].flatMap((s) => [...s]))].sort((a, b) =>
  a.localeCompare(b),
);
const indexOf = new Map(sources.map((s, i) => [s, i]));

const itemNames = await getJson("https://static.runelite.net/cache/item/names.json");
const items = {};
const rates = {};
const otherRates = {};
for (const [id, name] of Object.entries(itemNames)) {
  const found = sourcesByItem.get(name);
  if (!found) {
    // Fished, or out of a chest RuneLite has no name for.
    const best = [...(chancesByItem.get(name)?.keys() ?? [])]
      .map((place) => oneIn(name, place))
      .filter((n) => n > 1);
    if (best.length > 0) otherRates[id] = Math.min(...best);
    continue;
  }
  const listed = found.size <= MAX_SOURCES_PER_ITEM ? [...found] : [];
  items[id] = listed.map((s) => indexOf.get(s));
  if (listed.length > 0) rates[id] = listed.map((s) => oneIn(name, s));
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
  /** Item id -> one in how many kills, for each of those in \`items\`. 0 when
   * the Wiki doesn't say. As the Wiki has it: see luck-rates.ts before use. */
  rates: Record<string, number[]>;
  /** The same for an item without a known source, like a rare fish. */
  otherRates: Record<string, number>;
}

const dropData: DropData = ${JSON.stringify({ sources, pictures, items, rates, otherRates })};
export default dropData;
`,
);
console.log(`${sources.length} sources, ${Object.keys(items).length} items`);

// ---- What drops are worth that can't be sold themselves

const PRICES = "https://prices.runescape.wiki/api/v1/osrs";
const { data: latest } = await getJson(`${PRICES}/latest`);
/** name -> { id, price } of everything with a price. */
const sold = new Map();
for (const { id, name } of await getJson(`${PRICES}/mapping`)) {
  const p = latest[id];
  if (p?.high || p?.low) sold.set(name, { id, price: ((p.high || p.low) + (p.low || p.high)) / 2 });
}

const recipesByMaterial = new Map();
for (const { production_json: json } of await readTable("recipe", ["production_json"])) {
  const { output, materials } = JSON.parse(json);
  if (!output?.name || !materials?.length) continue;
  for (const { name } of materials) getOrAdd(recipesByMaterial, name, () => []).push({ output, materials });
}

const amount = (quantity) => Number(String(quantity).replaceAll(",", "")) || 1;
const MAX_STEPS = 4;

/** Vestige -> icon -> ring: the price of what it ends up in, less what else goes
 * in, shared by the parts that can't be sold. As item id -> how many times its
 * price; null when it's part of nothing that can be sold. */
function madeInto(name, before = []) {
  if (sold.has(name)) {
    const { id, price } = sold.get(name);
    return { value: price, prices: new Map([[id, 1]]), coins: 0 };
  }
  if (before.length > MAX_STEPS || before.includes(name)) return null;
  let best = null;
  for (const { output, materials } of recipesByMaterial.get(name) ?? []) {
    const product = madeInto(output.name, [...before, name]);
    if (!product) continue;
    const made = amount(output.quantity);
    const prices = new Map([...product.prices].map(([id, n]) => [id, n * made]));
    let value = product.value * made;
    let coins = product.coins * made;
    let parts = 0;
    for (const m of materials) {
      const n = amount(m.quantity);
      if (m.name === "Coins") {
        coins -= n;
        value -= n;
      } else if (sold.has(m.name)) {
        const { id, price } = sold.get(m.name);
        prices.set(id, (prices.get(id) ?? 0) - n);
        value -= n * price;
      } else parts += n;
    }
    if (best && value / parts <= best.value) continue;
    best = {
      value: value / parts,
      prices: new Map([...prices].map(([id, n]) => [id, n / parts])),
      coins: coins / parts,
    };
  }
  return best && best.value > 0 ? best : null;
}

const alchById = new Map();
for (const { item_id: ids, high_alchemy_value: alch } of await readTable("infobox_item", ["item_id", "high_alchemy_value"])) {
  for (const id of [ids ?? []].flat()) if (alch > 0) alchById.set(String(id), alch);
}

const parts = {};
const alch = {};
const short = (n) => Number(n.toPrecision(6));
for (const id of [...Object.keys(rates), ...Object.keys(otherRates)]) {
  const name = itemNames[id];
  if (sold.has(name)) continue;
  const made = madeInto(name);
  if (made) parts[id] = [short(made.coins), ...[...made.prices].map(([i, n]) => [i, short(n)])];
  if (alchById.has(id)) alch[id] = alchById.get(id);
}
writeFileSync(
  new URL("../src/data/item-worth.ts", import.meta.url),
  `// Made by scripts/update-drop-sources.mjs, don't edit by hand.

/** A drop that can't be sold, but what it's made into can: coins, and then item
 * ids with how many times their price to add. */
export const MADE_INTO: Record<string, [number, ...[number, number][]]> = ${JSON.stringify(parts)};

/** High alchemy value of the drops that can't be sold. */
export const HIGH_ALCH: Record<string, number> = ${JSON.stringify(alch)};
`,
);
console.log(`${Object.keys(parts).length} made into something, ${Object.keys(alch).length} with an alch value`);
