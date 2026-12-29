// Grand Exchange prices, for the GP on the stats tab. From the OSRS Wiki, which
// gets them from RuneLite players.

const BASE_URL = "https://prices.runescape.wiki/api/v1/osrs";
const HEADERS = { "User-Agent": "osrs-clan-site item prices" };

async function getPrices(
  path: string,
): Promise<Record<string, Record<string, number | null>>> {
  const res = await fetch(`${BASE_URL}/${path}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`Wiki prices returned ${res.status}`);
  return ((await res.json()) as { data: never }).data;
}

/** Between what people buy and sell for. */
function middle(a?: number | null, b?: number | null): number {
  if (a && b) return Math.round((a + b) / 2);
  return a || b || 0;
}

/** Item id -> price. The average of a day, so one odd trade changes nothing; the
 * last trade for what wasn't traded in a day. */
export async function loadItemPrices(): Promise<Record<string, number>> {
  const [day, latest] = await Promise.all([
    getPrices("24h"),
    getPrices("latest"),
  ]);
  const prices: Record<string, number> = {};
  for (const [id, last] of Object.entries(latest)) {
    const price =
      middle(day[id]?.avgHighPrice, day[id]?.avgLowPrice) ||
      middle(last.high, last.low);
    if (price > 0) prices[id] = price;
  }
  return prices;
}
