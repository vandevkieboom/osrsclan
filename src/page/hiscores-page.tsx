import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SiteHeader } from "../components/site-header";
import { SiteFooter } from "../components/site-footer";
import {
  fetchGroupBulkGained,
  fetchGroupBulkHiscores,
  fetchGroupRoles,
  type WomBulkGainedEntry,
  type WomBulkHiscoresEntry,
} from "../services/wom";
import { getRankForRole } from "../services/profile";
import { useAuth } from "../context/auth-context";
import { PlayerSearchInput } from "../components/hiscores/player-search-input";
import { MetricSelect } from "../components/hiscores/metric-select";
import { RankSelect } from "../components/hiscores/rank-select";
import { ClanHiscores } from "../components/hiscores/clan-hiscores";
import { EventHiscores } from "../components/hiscores/event-hiscores";
import { FastestTimesView } from "../components/hiscores/fastest-times-view";

const TABS = [
  { tab: null, name: "Clan Hiscores" },
  { tab: "event", name: "Event Hiscores" },
  { tab: "times", name: "Clan Records" },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const NEW_PLAYER_DAYS = 14;
const INACTIVE_DAYS = 28;

function isInactive({ player }: WomBulkGainedEntry, now: number): boolean {
  const daysSince = (date: string) => (now - new Date(date).getTime()) / DAY_MS;
  if (
    player.registeredAt &&
    daysSince(player.registeredAt) <= NEW_PLAYER_DAYS
  ) {
    return false;
  }
  return (
    player.lastChangedAt !== null &&
    daysSince(player.lastChangedAt) >= INACTIVE_DAYS
  );
}

export function HiscoresPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.find((t) => t.tab === searchParams.get("tab"))?.tab ?? null;
  const metric = searchParams.get("metric") || "overall";
  const rankFilter = searchParams.get("rank")?.toLowerCase() || null;

  const [now] = useState(Date.now);
  const [search, setSearch] = useState("");
  const [roles, setRoles] = useState<Map<string, string> | null>(null);
  const [hiscores, setHiscores] = useState<WomBulkHiscoresEntry[] | null>(null);
  const [gained, setGained] = useState<Map<string, WomBulkGainedEntry> | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  function updateParams(updates: Record<string, string | null>) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(updates)) {
          if (v === null) next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );
  }

  // Each of these holds everything for every member, so choosing another
  // skill or boss doesn't load anything.
  useEffect(() => {
    let cancelled = false;
    fetchGroupBulkHiscores()
      .then((data) => {
        if (!cancelled) setHiscores(data);
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "Failed to load hiscores.",
          );
      });
    // The page works without these two, so they fail quietly.
    fetchGroupRoles()
      .then((map) => {
        if (!cancelled) setRoles(map);
      })
      .catch(() => {});
    fetchGroupBulkGained("month")
      .then((rows) => {
        if (!cancelled)
          setGained(
            new Map(
              rows.map((row) => [row.player.username.toLowerCase(), row]),
            ),
          );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const inactiveNames = useMemo(
    () =>
      gained &&
      new Set(
        [...gained].filter(([, row]) => isInactive(row, now)).map(([k]) => k),
      ),
    [gained, now],
  );

  const getRankKey = (username: string) =>
    getRankForRole(roles?.get(username.toLowerCase()))?.name.toLowerCase();

  const rankCounts = useMemo(() => {
    if (!roles || !hiscores) return null;
    const counts = new Map<string, number>();
    for (const { player } of hiscores) {
      const key = getRankForRole(
        roles.get(player.username.toLowerCase()),
      )?.name.toLowerCase();
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [roles, hiscores]);

  let rowFilter: ((row: { username: string }) => boolean) | undefined;
  if (rankFilter === "inactive" && inactiveNames) {
    rowFilter = ({ username }) => inactiveNames.has(username.toLowerCase());
  } else if (rankFilter && rankFilter !== "inactive" && roles) {
    rowFilter = ({ username }) => getRankKey(username) === rankFilter;
  }

  return (
    <>
      <SiteHeader />

      <div className="page">
        <div className="page-head">
          <div className="page-eyebrow">Wise Old Man</div>
          <h1 className="page-title">Hiscores</h1>
          <p className="page-sub">
            Clan hiscores across every skill, boss and activity. When an event
            is running, check the hiscores to see how you stack up against the
            rest of the clan.
          </p>
        </div>

        <div className="hiscores-panel">
          <div className="metric-select-wrap">
            <div className="event-tabs-left">
              {TABS.map((t) => (
                <button
                  key={t.name}
                  type="button"
                  className={`event-tab-btn${t.tab === tab ? " active" : ""}`}
                  onClick={() => updateParams({ tab: t.tab })}
                >
                  {t.name}
                </button>
              ))}
            </div>
            {tab !== "times" && (
              <div className="metric-controls-right">
                {tab === null && (
                  <>
                    <RankSelect
                      value={rankFilter}
                      onChange={(v) => updateParams({ rank: v })}
                      counts={rankCounts}
                      totalMembers={hiscores?.length ?? 0}
                      inactiveCount={inactiveNames?.size ?? null}
                    />
                    <div className="hs-metric-select">
                      <MetricSelect
                        value={metric}
                        onChange={(v) => updateParams({ metric: v })}
                      />
                    </div>
                  </>
                )}
                <PlayerSearchInput value={search} onChange={setSearch} />
              </div>
            )}
          </div>

          {tab === "times" && (
            <FastestTimesView
              selectedKey={searchParams.get("boss")}
              onSelect={(key) => updateParams({ boss: key })}
            />
          )}

          {tab === "event" && (
            <EventHiscores
              selectedId={Number(searchParams.get("event")) || null}
              onSelect={(id) => updateParams({ event: String(id) })}
              search={search}
              roles={roles}
              ownName={user?.runescapeName}
              onClearFilters={() => setSearch("")}
            />
          )}

          {tab === null && (
            <ClanHiscores
              metric={metric}
              onMetricChange={(v) => updateParams({ metric: v })}
              hiscores={hiscores}
              gained={gained}
              error={error}
              search={search}
              rowFilter={rowFilter}
              roles={roles}
              ownName={user?.runescapeName}
              onClearFilters={() => {
                setSearch("");
                updateParams({ rank: null });
              }}
            />
          )}
        </div>
      </div>

      <SiteFooter />
    </>
  );
}
