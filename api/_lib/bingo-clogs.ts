// "Account progression" on the stats tab: every new collection log slot in the clan on
// one day of the bingo. RuneProfile keeps a list of those with their dates, for
// everybody who uses its plugin.

export interface NewClog {
  name: string;
  itemId: number;
  at: string;
}

const CLAN = "Time Served";
const PAGE_SIZE = 50;
/** A busy day is about ten pages; this only stops an endless loop. */
const MAX_PAGES = 60;

interface ActivityPage {
  activities: {
    data: { itemId: number };
    /** UTC, but without saying so: "2026-12-29 07:03:43.124254". */
    createdAt: string;
    account: { username: string };
  }[];
  nextCursor: string | null;
  hasMore: boolean;
}

export async function loadNewClogs(
  opts: { baseUrl: string; headers: Record<string, string> },
  from: number,
  to: number,
): Promise<NewClog[]> {
  const found: NewClog[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = new URLSearchParams({
      activityTypes: "new_item_obtained",
      limit: String(PAGE_SIZE),
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
      ...(cursor ? { cursor } : {}),
    });
    const res = await fetch(
      `${opts.baseUrl}/clans/${encodeURIComponent(CLAN)}/activities?${query}`,
      { headers: opts.headers },
    );
    if (!res.ok) throw new Error(`RuneProfile returned ${res.status}`);
    const answer = (await res.json()) as ActivityPage;
    for (const { data, createdAt, account } of answer.activities) {
      found.push({
        name: account.username,
        itemId: data.itemId,
        at: `${createdAt.slice(0, 19).replace(" ", "T")}Z`,
      });
    }
    if (!answer.hasMore || !answer.nextCursor) return found;
    cursor = answer.nextCursor;
  }
  throw new Error("RuneProfile's list didn't end");
}
