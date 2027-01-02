import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SiteHeader } from "../components/site-header";
import { SiteFooter } from "../components/site-footer";
import { CharacterView } from "../components/profile/character-view";
import { ProfileList } from "../components/profile/profile-list";
import { TrophyDialog } from "../components/profile/trophy-dialog";
import { useAuth } from "../context/auth-context";
import {
  METRIC_GROUPS,
  fetchGroupRoles,
  getWomMetricIcon,
} from "../services/wom";
import {
  addTrophy,
  fetchTrophies,
  fetchWomPlayer,
  getRankForRole,
  removeTrophy,
  type RsnProfile,
  type WomPlayer,
} from "../services/profile";

// The order of the skills tab in the game, three in a row.
const SKILLS = [
  "attack",
  "hitpoints",
  "mining",
  "strength",
  "agility",
  "smithing",
  "defence",
  "herblore",
  "fishing",
  "ranged",
  "thieving",
  "cooking",
  "prayer",
  "crafting",
  "firemaking",
  "magic",
  "fletching",
  "woodcutting",
  "runecrafting",
  "slayer",
  "farming",
  "construction",
  "hunter",
  "sailing",
];
const SKILL_METRICS = METRIC_GROUPS.find(
  (g) => g.groupLabel === "Skills",
)!.metrics;
const BOSS_METRICS = METRIC_GROUPS.find(
  (g) => g.groupLabel === "Bosses",
)!.metrics;

// Raid bosses are split into their own section — a raw top-KC sort buries
// them under whichever easy boss the player happens to grind the most,
// even though raids are the actual difficulty benchmark clan members care
// about. Keep in sync with RAID_METRICS in api/_lib/discord.ts (/profile).
const RAID_METRIC_VALUES = [
  "theatre_of_blood",
  "theatre_of_blood_hard_mode",
  "tombs_of_amascut",
  "tombs_of_amascut_expert",
  "chambers_of_xeric",
  "chambers_of_xeric_challenge_mode",
  "the_fractured_archive",
];

const DEFAULT_LIGHT_COLOR = "#a3241a";
const COMBAT_LEVEL_ICON =
  "https://oldschool.runescape.wiki/images/Combat_icon.png";
const XP_ICON = "https://oldschool.runescape.wiki/images/Lamp.png";

export function ProfilePage() {
  const { user, isAdmin, isLoading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState("");
  const [rsn, setRsn] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [player, setPlayer] = useState<WomPlayer | null>(null);
  const [profileExtras, setProfileExtras] = useState<RsnProfile | null>(null);
  const [roles, setRoles] = useState<Map<string, string> | null>(null);
  const [trophiesOpen, setTrophiesOpen] = useState(false);

  useEffect(() => {
    fetchGroupRoles()
      .then(setRoles)
      .catch(() => {
        /* rank is a nice-to-have — silently omit it if roles can't load */
      });
  }, []);

  function loadProfile(target: string) {
    setRsn(target);
    setSearchInput(target);
    setLoading(true);
    setError(null);
    setPlayer(null);
    setProfileExtras(null);

    // Own-backend trophy/member-since data is a nice-to-have layered on top
    // of the real Wise Old Man stats — if it fails (or there's no backend
    // at all, e.g. local `vite` dev without `vercel dev`), the profile
    // should still render with an empty trophy case rather than dying.
    fetchTrophies(target)
      .then(setProfileExtras)
      .catch(() => setProfileExtras({ trophies: [], avatarUrl: null }));

    fetchWomPlayer(target)
      .then(setPlayer)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load profile");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const fromUrl = searchParams.get("rsn");
    if (fromUrl) {
      // This runs again once auth is known; the profile is loading by then.
      if (!rsn) loadProfile(fromUrl);
      return;
    }
    // Auth resolves asynchronously — wait for it before falling back to the
    // signed-in user's own saved RSN, otherwise this fires before `user` is
    // populated and never shows their own profile by default.
    if (authLoading) return;
    if (user?.runescapeName) {
      // So the address also works for whoever they send it to.
      setSearchParams({ rsn: user.runescapeName }, { replace: true });
      loadProfile(user.runescapeName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading]);

  function runSearch() {
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    setSearchParams({ rsn: trimmed }, { replace: true });
    loadProfile(trimmed);
  }

  async function handleAddTrophy(label: string, date: string) {
    if (!rsn) return;
    const trophy = await addTrophy(rsn, label, date);
    setProfileExtras((prev) =>
      prev ? { ...prev, trophies: [trophy, ...prev.trophies] } : prev,
    );
  }

  async function handleRemoveTrophy(id: number) {
    await removeTrophy(id);
    setProfileExtras((prev) =>
      prev
        ? { ...prev, trophies: prev.trophies.filter((t) => t.id !== id) }
        : prev,
    );
  }

  const rank = rsn ? getRankForRole(roles?.get(rsn.toLowerCase())) : null;

  const snapshot = player?.latestSnapshot?.data;
  const trophies = profileExtras?.trophies ?? [];

  const skills = SKILLS.map((value) => ({
    key: value,
    name: SKILL_METRICS.find((m) => m.value === value)!.label,
    level: snapshot?.skills[value]?.level,
  }));

  // Wise Old Man says -1 for a boss someone isn't ranked in.
  const kills = BOSS_METRICS.map((m) => ({
    key: m.value,
    name: m.label,
    icon: getWomMetricIcon(m.value),
    value: Math.max(0, snapshot?.bosses[m.value]?.kills ?? 0),
  })).sort((a, b) => b.value - a.value);
  const raids = kills.filter((b) => RAID_METRIC_VALUES.includes(b.key));
  const bosses = kills.filter(
    (b) => !RAID_METRIC_VALUES.includes(b.key) && b.value > 0,
  );

  const stats = player && [
    {
      label: "Combat",
      icon: COMBAT_LEVEL_ICON,
      value: player.combatLevel?.toLocaleString("en-US"),
    },
    {
      label: "Total level",
      icon: getWomMetricIcon("overall"),
      value: snapshot?.skills.overall?.level.toLocaleString("en-US"),
    },
    {
      label: "Total XP",
      icon: XP_ICON,
      value: player.exp ? `${(player.exp / 1e6).toFixed(1)}M` : undefined,
    },
    {
      label: "EHP",
      icon: getWomMetricIcon("ehp"),
      value: Math.round(player.ehp).toLocaleString("en-US"),
    },
    {
      label: "EHB",
      icon: getWomMetricIcon("ehb"),
      value: Math.round(player.ehb).toLocaleString("en-US"),
    },
  ];

  return (
    <>
      <SiteHeader />

      <div className="page">
        <div className="profile-top">
          <div className="profile-search">
            <input
              className="profile-search-input"
              type="text"
              placeholder="Find a player"
              aria-label="Find a player"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runSearch()}
            />
            <button
              type="button"
              className="admin-btn-primary"
              onClick={runSearch}
            >
              View
            </button>
          </div>
        </div>

        {!rsn && !loading && (
          <div className="profile-state-card">
            <div className="profile-state-title">No profile loaded</div>
            <div className="profile-state-sub">
              Enter an OSRS name above to view a profile
              {!user?.runescapeName && ", or link your own in Settings"}.
            </div>
          </div>
        )}

        {loading && (
          <div className="profile-state-card">
            <div className="profile-state-sub">
              Loading stats from Wise Old Man…
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="profile-error-card">
            <div className="profile-state-title">Couldn't load "{rsn}"</div>
            <div className="profile-state-sub">
              {error}. Make sure the name is tracked on Wise Old Man, or try
              again.
            </div>
            <button
              type="button"
              className="admin-btn-primary"
              onClick={() => rsn && loadProfile(rsn)}
            >
              Retry
            </button>
          </div>
        )}

        {player && stats && !loading && !error && (
          <>
            <section
              className="profile-banner"
              style={
                {
                  "--rank-light": rank?.color ?? DEFAULT_LIGHT_COLOR,
                } as React.CSSProperties
              }
            >
              <div className="profile-banner-text">
                <h1 className="profile-display-name">{player.displayName}</h1>
                <div className="profile-rank-row">
                  {rank && (
                    <span
                      className="profile-rank-name"
                      style={{ color: rank.color }}
                    >
                      <img src={rank.icon} alt="" />
                      {rank.name}
                    </span>
                  )}
                  {profileExtras && (trophies.length > 0 || isAdmin) && (
                    <button
                      type="button"
                      className="profile-trophy-count"
                      onClick={() => setTrophiesOpen(true)}
                    >
                      <img src="/trophy.png" alt="" />
                      {trophies.length}{" "}
                      {trophies.length === 1 ? "trophy" : "trophies"}
                    </button>
                  )}
                </div>
                <div className="profile-stats">
                  {stats.map((stat) => (
                    <div key={stat.label} className="profile-stat">
                      <img src={stat.icon} alt="" />
                      <div className="profile-stat-value">
                        {stat.value ?? "—"}
                      </div>
                      <div className="profile-stat-label">{stat.label}</div>
                    </div>
                  ))}
                </div>
              </div>
              <CharacterView
                rsn={player.displayName}
                className="profile-character"
              />
            </section>

            <div className="profile-lists">
              <section className="profile-panel">
                <h2>Skills</h2>
                <div className="profile-skills">
                  {skills.map((skill) => (
                    <div
                      key={skill.key}
                      className={`profile-skill${(skill.level ?? 0) >= 99 ? " profile-skill--max" : ""}`}
                    >
                      <img src={getWomMetricIcon(skill.key)} alt={skill.name} />
                      {skill.level ?? "—"}
                    </div>
                  ))}
                </div>
              </section>
              <ProfileList title="Raids" rows={raids} />
              <ProfileList
                key={player.displayName}
                title="Bosses"
                rows={bosses}
                emptyText="No boss kills yet."
              />
            </div>

            {trophiesOpen && (
              <TrophyDialog
                trophies={trophies}
                isAdmin={isAdmin}
                onAdd={handleAddTrophy}
                onRemove={handleRemoveTrophy}
                onClose={() => setTrophiesOpen(false)}
              />
            )}
          </>
        )}
      </div>

      <SiteFooter />
    </>
  );
}
