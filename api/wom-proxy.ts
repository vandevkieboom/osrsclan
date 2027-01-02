import { waitUntil } from "@vercel/functions";
import { withErrorHandling } from "./_lib/handler.js";
import {
  fetchWomStatsByRsnKey,
  getBoardConfigMemoised,
  refreshGoalLatestValues,
} from "./_lib/board.js";
import { notifyBoardChanged } from "./_lib/board-cache.js";
import { loadItemPrices } from "./_lib/item-prices.js";
import {
  loadBingoHours,
  loadKillsAround,
  MOMENT_MS,
  type BingoHours,
} from "./_lib/bingo-hours.js";
import { isSkillMetric } from "./_lib/icons.js";
import { keep, readKept } from "./_lib/kept-cache.js";

const BASE_URL = "https://api.wiseoldman.net/v2";
// Keep in sync with WOM_GROUP_ID in src/constants.ts, vite.config.ts, and
// api/runeprofile-proxy.ts.
const GROUP_ID = 22206;
const API_KEY = process.env.WOM_API_KEY ?? "";

const WOM_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "User-Agent": "vandevkieboom",
  ...(API_KEY ? { "x-api-key": API_KEY } : {}),
};

// A bundle of bingo-kills is asked of WOM slowly, on purpose.
export const config = { maxDuration: 120 };

const HOURS_KEY = "hours";
const HOURS_FRESH_MS = 30 * 60 * 1000;
const HOURS_USABLE_MS = 12 * 60 * 60 * 1000;

/** After the answer, so the visitor doesn't wait for it. */
function inBackground(work: () => Promise<unknown>) {
  waitUntil(
    work().catch((err) => console.error("Failed to look up again:", err)),
  );
}

const PERIOD_RE = /^(week|month)$/;

/**
 * WOM's group-competitions list (and the single-competition endpoint) do not
 * actually return a `status` field at all — confirmed against the live API,
 * not assumed. Status has to be derived from the timestamps instead.
 */
function classifyCompetition(
  c: { startsAt: string; endsAt: string },
): "ongoing" | "upcoming" | "finished" {
  const now = Date.now();
  const starts = new Date(c.startsAt).getTime();
  const ends = new Date(c.endsAt).getTime();
  if (now < starts) return "upcoming";
  if (now > ends) return "finished";
  return "ongoing";
}

/**
 * The clan also creates WOM competitions for purposes other than a public
 * weekly event — most notably one per bingo, used purely to eyeball xp/kc
 * movement on WOM's own site. The bingo board's own xp/kc tiles never read
 * this (they come from bulk-hiscores against a baseline set at reset, not
 * from any competition object), so a bingo-tracking competition existing has
 * no effect on the board — but without this filter it would still show up in
 * `!event` as if it were a real event with "official" top-3 standings, which
 * it isn't; nobody is actually competing in it.
 *
 * A positive match rather than an exclude list on purpose: the clan titles
 * every real event "<thing> - SOTW/BOTW/ROTW (date range)", so anything named
 * for another purpose is excluded automatically, without this needing to know
 * every non-event name in advance the way an exclude-"bingo" check would.
 *
 * Matches any "<letter>OTW" rather than a fixed list: the first Raid of the
 * Week (ROTW, Dec 2026) was silently hidden from the site and !event because
 * only SOTW and BOTW were listed here.
 *
 * Returns the label itself ("ROTW"), or null for a non-event competition.
 */
function weeklyEventLabel(title: string): string | null {
  return /\b[a-z]otw\b/i.exec(title)?.[0].toUpperCase() ?? null;
}

function isRealCompetition(title: string): boolean {
  return weeklyEventLabel(title) !== null;
}

export default withErrorHandling(async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { type } = req.query;

  if (type === "bulk-gained") {
    const { period } = req.query;
    if (typeof period !== "string" || !PERIOD_RE.test(period)) {
      res.status(400).json({ error: "Invalid period" });
      return;
    }
    const upstream = await fetch(
      `${BASE_URL}/groups/${GROUP_ID}/bulk-gained?period=${period}`,
      { headers: WOM_HEADERS },
    );
    if (upstream.status === 429) {
      res
        .status(429)
        .json({ error: "Rate limit hit — wait a moment and try again." });
      return;
    }
    res.setHeader(
      "Cache-Control",
      "s-maxage=3600, stale-while-revalidate=3600",
    );
    res.status(upstream.status).json(await upstream.json());
  } else if (type === "bulk-hiscores") {
    const upstream = await fetch(
      `${BASE_URL}/groups/${GROUP_ID}/bulk-hiscores`,
      { headers: WOM_HEADERS },
    );
    if (upstream.status === 429) {
      res
        .status(429)
        .json({ error: "Rate limit hit — wait a moment and try again." });
      return;
    }
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=60");
    res.status(upstream.status).json(await upstream.json());
  } else if (type === "roles") {
    const upstream = await fetch(`${BASE_URL}/groups/${GROUP_ID}`, {
      headers: WOM_HEADERS,
    });
    if (upstream.status === 429) {
      res
        .status(429)
        .json({ error: "Rate limit hit — wait a moment and try again." });
      return;
    }
    if (!upstream.ok) {
      res.status(upstream.status).json(await upstream.json());
      return;
    }
    const group = (await upstream.json()) as {
      memberships?: Array<{
        player: { username: string };
        role: string;
      }>;
    };
    res.setHeader(
      "Cache-Control",
      "s-maxage=3600, stale-while-revalidate=3600",
    );
    res.status(200).json({ memberships: group.memberships ?? [] });
  } else if (type === "events") {
    // Every weekly event, newest first: the menu of the Event Hiscores tab.
    const upstream = await fetch(
      `${BASE_URL}/groups/${GROUP_ID}/competitions?limit=50`,
      { headers: WOM_HEADERS },
    );
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: "Failed to load events." });
      return;
    }
    const comps = (await upstream.json()) as Array<{
      id: number;
      title: string;
      metric: string;
      startsAt: string;
      endsAt: string;
    }>;
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=60");
    res.status(200).json(
      comps
        .filter((c) => isRealCompetition(c.title))
        .map(({ id, title, metric, startsAt, endsAt }) => ({
          id,
          title,
          metric,
          startsAt,
          endsAt,
        })),
    );
  } else if (type === "event") {
    const { id } = req.query;
    if (typeof id !== "string" || !/^\d{1,9}$/.test(id)) {
      res.status(400).json({ error: "Invalid event" });
      return;
    }
    const upstream = await fetch(`${BASE_URL}/competitions/${id}`, {
      headers: WOM_HEADERS,
    });
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: "Failed to load event." });
      return;
    }
    const comp = (await upstream.json()) as {
      id: number;
      title: string;
      metric: string;
      startsAt: string;
      endsAt: string;
      groupId: number | null;
      participations: Array<{
        player: { username: string; displayName: string; type: string };
        progress: { gained: number; start: number; end: number };
      }>;
    };
    if (comp.groupId !== GROUP_ID || !isRealCompetition(comp.title)) {
      res.status(404).json({ error: "No such event." });
      return;
    }
    // The result of a finished event doesn't change any more.
    res.setHeader(
      "Cache-Control",
      classifyCompetition(comp) === "finished"
        ? "s-maxage=86400, stale-while-revalidate=604800"
        : "s-maxage=300, stale-while-revalidate=60",
    );
    res.status(200).json({
      id: comp.id,
      title: comp.title,
      metric: comp.metric,
      startsAt: comp.startsAt,
      endsAt: comp.endsAt,
      // Every clan member is signed up, but most of them don't take part.
      participations: comp.participations
        .filter((p) => p.progress.gained > 0)
        .map(({ player, progress }) => ({
          player: {
            username: player.username,
            displayName: player.displayName,
            type: player.type,
          },
          progress: {
            gained: progress.gained,
            start: progress.start,
            end: progress.end,
          },
        })),
    });
  } else if (type === "event-summary") {
    // Backs the RuneLite plugin's `!event` command. Deliberately separate
    // from `type=event` above (which the website's Events tab uses) rather
    // than changing that endpoint's shape: this needs to report *every*
    // currently-ongoing competition, not silently pick one, since the clan
    // does sometimes overlap a BOTW and a SOTW rather than always running
    // them one at a time. `comps.find(...)` (singular) would show one and
    // give no indication a second was even running.
    //
    // Also reports "none" explicitly when nothing is ongoing or upcoming,
    // rather than falling back to comps[0] the way type=event does — that
    // fallback can surface a competition that finished long ago as if it
    // were current, exactly what would happen during a bingo or any other
    // quiet week with nothing running on WOM.
    const compsRes = await fetch(
      `${BASE_URL}/groups/${GROUP_ID}/competitions?limit=20`,
      { headers: WOM_HEADERS },
    );
    if (compsRes.status === 429) {
      res
        .status(429)
        .json({ error: "Rate limit hit — wait a moment and try again." });
      return;
    }
    if (!compsRes.ok) {
      res.status(compsRes.status).json(await compsRes.json());
      return;
    }
    const allComps = (await compsRes.json()) as Array<{
      id: number;
      title: string;
      startsAt: string;
      endsAt: string;
    }>;
    // Excludes non-public competitions (a bingo's own xp/kc tracking comp,
    // say) — see isRealCompetition. Without this, !event would report a
    // bingo-tracking competition as if it were a real event complete with a
    // "top 3" nobody is actually competing for.
    const comps = allComps.filter((c) => isRealCompetition(c.title));

    const ongoing = comps.filter((c) => classifyCompetition(c) === "ongoing");
    const upcoming = comps.filter((c) => classifyCompetition(c) === "upcoming");
    const targets = ongoing.length > 0 ? ongoing : upcoming;
    const status = ongoing.length > 0 ? "ongoing" : upcoming.length > 0 ? "upcoming" : "none";

    // Read unconditionally now, not only on the no-competition path: a real
    // SOTW/BOTW can be genuinely running at the same time as a bingo (the
    // clan doesn't always pause one for the other), and !event needs to say
    // so either way rather than only when nothing else is happening to
    // report. One tiny read per cache window of this response (see the
    // s-maxage below), and only when somebody actually typed !event.
    const bingoActive = (await getBoardConfigMemoised()).row?.bingo_active ?? false;

    if (targets.length === 0) {
      // Told apart from "there's genuinely nothing going on" so the plugin
      // can say something more useful than "no BOTW/SOTW" during a bingo -
      // the bingo's own xp/kc tracking competition (if any) was just
      // filtered out above precisely because it isn't a real event, but
      // that doesn't mean nothing is happening.
      res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=60");
      res.status(200).json({ status, competitions: [], bingoActive });
      return;
    }

    const details = await Promise.all(
      targets.map((t) =>
        fetch(`${BASE_URL}/competitions/${t.id}`, { headers: WOM_HEADERS }).then((r) =>
          r.ok ? r.json() : null,
        ),
      ),
    );
    // metricType decided here, once, from the one canonical skill list
    // (api/_lib/icons.ts) rather than the plugin keeping its own copy just
    // for this — that list already has to stay in sync between the website
    // and the plugin for tile icons, and a third copy is a third place to
    // drift.
    //
    // `label` likewise: the plugin shows it as is, so a new kind of weekly
    // event needs no plugin release. Taken from the title, since the metric
    // can't tell a raid from a boss.
    const competitions = (
      details.filter(Boolean) as Array<{ metric: string; title: string }>
    ).map((c) => ({
      ...c,
      metricType: isSkillMetric(c.metric) ? "xp" : "kc",
      label: weeklyEventLabel(c.title),
    }));

    // targets.length > 0 but every detail fetch failed (a WOM blip, a
    // timeout) is a fetch failure, not "zero competitions" — the list step
    // above already proved at least one is genuinely ongoing/upcoming. Confirmed
    // live: one failed fetch here used to get cached for the full 5 minutes
    // below as if it were a real, valid answer, so a single transient WOM
    // hiccup made !event wrongly report "nothing running" to the whole clan
    // for 5 minutes straight. No-store instead, so the next request — maybe
    // the very next poll — tries WOM again fresh rather than being stuck
    // repeating today's one bad moment.
    if (competitions.length === 0) {
      res.setHeader("Cache-Control", "no-store");
      res.status(200).json({ status: "none", competitions: [], bingoActive });
      return;
    }

    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=60");
    res.status(200).json({ status, competitions, bingoActive });
  } else if (type === "bingo-hours") {
    const lookUp = async () => {
      const found = await loadBingoHours({
        baseUrl: BASE_URL,
        groupId: GROUP_ID,
        headers: WOM_HEADERS,
      });
      if (found) await keep(HOURS_KEY, found);
      return found;
    };
    // Over a megabyte from WOM for a list that only moves when somebody logs
    // out, so one answer for everybody per half hour. An older one goes out
    // right away, and the next visitor gets the new one.
    const kept = await readKept<BingoHours>(HOURS_KEY);
    const age = kept ? Date.now() - kept.at : Infinity;
    let hours = kept?.value ?? null;
    if (age > HOURS_USABLE_MS) {
      try {
        hours = await lookUp();
      } catch (err) {
        console.error("Failed to load bingo hours:", err);
        res.setHeader("Cache-Control", "no-store");
        res.status(502).json({ error: "Failed to load hours from WOM." });
        return;
      }
    } else if (age > HOURS_FRESH_MS) {
      inBackground(lookUp);
      res.setHeader("Cache-Control", "s-maxage=60");
      res.status(200).json(hours);
      return;
    }
    res.setHeader(
      "Cache-Control",
      "s-maxage=1800, stale-while-revalidate=3600",
    );
    res.status(200).json(hours ?? { players: [] });
  } else if (type === "item-prices") {
    let prices: Record<string, number>;
    try {
      prices = await loadItemPrices();
    } catch (err) {
      console.error("Failed to load item prices:", err);
      res.setHeader("Cache-Control", "no-store");
      res.status(502).json({ error: "Failed to load item prices." });
      return;
    }
    // One look a day for everybody together.
    res.setHeader(
      "Cache-Control",
      "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
    );
    res.status(200).json(prices);
  } else if (type === "bingo-kills") {
    // "2026-12-27T13:00:00.000Z~zulrah~nex,2026-12-27T13:10:00.000Z~yama"
    // Pages from before 29 December 2026 name the bosses separately.
    const { metrics: shared } = req.query;
    const isLoose = typeof shared === "string";
    const questions = String(req.query.moments)
      .split(",")
      .map((question) => {
        const [moment, ...metrics] = question.split("~");
        return {
          moment: Date.parse(moment),
          metrics: isLoose ? shared.split(",") : metrics,
          isLoose,
        };
      });
    if (
      questions.length > 36 ||
      !questions.every(
        ({ moment, metrics }) =>
          moment % MOMENT_MS === 0 &&
          moment <= Date.now() &&
          metrics.length > 0 &&
          metrics.length <= 60 &&
          metrics.every((m) => /^[a-z_]+$/.test(m)),
      )
    ) {
      res.status(400).json({ error: "Invalid moments or metrics" });
      return;
    }
    let answer: Awaited<ReturnType<typeof loadKillsAround>>;
    try {
      answer = await loadKillsAround(
        { baseUrl: BASE_URL, groupId: GROUP_ID, headers: WOM_HEADERS },
        questions,
      );
    } catch (err) {
      console.error("Failed to load bingo kills:", err);
      res.setHeader("Cache-Control", "no-store");
      res.status(502).json({ error: "Failed to load kills from WOM." });
      return;
    }
    if (!answer) {
      res.setHeader("Cache-Control", "no-store");
      res.status(404).json({ error: "No bingo right now" });
      return;
    }
    // The past doesn't change, so every moment is asked of WOM once. Only the
    // first update after it can still come in.
    if (answer.recheck) {
      inBackground(answer.recheck);
      res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=86400");
    } else {
      res.setHeader(
        "Cache-Control",
        answer.isFinal
          ? "public, max-age=2592000, s-maxage=2592000, immutable"
          : "s-maxage=10800, stale-while-revalidate=86400",
      );
    }
    res.status(200).json(answer.kills);
  } else if (type === "player") {
    const { username } = req.query;
    if (typeof username !== "string" || !username.trim()) {
      res.status(400).json({ error: "Invalid username" });
      return;
    }
    const upstream = await fetch(
      `${BASE_URL}/players/${encodeURIComponent(username)}`,
      { headers: WOM_HEADERS },
    );
    if (upstream.status === 429) {
      res
        .status(429)
        .json({ error: "Rate limit hit — wait a moment and try again." });
      return;
    }
    res.status(upstream.status).json(await upstream.json());
  } else if (type === "goal-reconcile") {
    // Vercel automatically sends this header on cron-triggered invocations
    // when CRON_SECRET is set on the project — see vercel.json's `crons`.
    // Same auth shape as runeprofile-proxy.ts's leaderboard-refresh cron.
    const expected = process.env.CRON_SECRET;
    if (!expected || req.headers.authorization !== `Bearer ${expected}`) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    // A redundant daily fallback for periods with zero site/plugin traffic —
    // the real pass runs on the poll (see loadPollState in
    // _lib/board-cache.ts).
    const womByRsnKey = await fetchWomStatsByRsnKey();
    if (!womByRsnKey) {
      res.status(502).json({ error: "Failed to load WOM hiscores." });
      return;
    }

    const result = await refreshGoalLatestValues(womByRsnKey);
    // The poll carries these totals and is cached until told otherwise.
    if (result.updated > 0) await notifyBoardChanged();
    res.status(200).json({ ok: true, ...result });
  } else {
    res.status(400).json({ error: "Invalid type" });
  }
});
