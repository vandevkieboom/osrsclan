import { useEffect, useRef, useState } from "react";
import { SiteHeader } from "../components/site-header";
import { SiteFooter } from "../components/site-footer";
import { useAuth } from "../context/auth-context";
import {
  fetchBoard,
  fetchBoardStatus,
  isOlderStamp,
  submitTileProof,
  type BoardData,
  type BoardStatus,
} from "../services/board";
import {
  fetchAdminSubmissions,
  reviewSubmission,
  type ReviewDecision,
  type ReviewQueue,
} from "../services/admin";
import { prepareKills } from "../hooks/useBingoKills";
import { BingoTimer } from "../components/bingo/bingo-timer";
import { BingoStats } from "../components/bingo/bingo-stats";
import { LatestDrops } from "../components/bingo/latest-drops";
import { TeamCard } from "../components/bingo/team-card";
import { possessive } from "../components/bingo/bingo-helpers";
import { TileFace } from "../components/bingo/tile-face";
import { TileDetailPanel } from "../components/bingo/tile-detail-panel";
import { Lightbox } from "../components/bingo/lightbox";
import { AdminReview } from "../components/bingo/admin-review";
import {
  PLACEHOLDER_BOARD,
  PLACEHOLDER_REVIEW_QUEUE,
} from "../components/bingo/placeholders";

type View = "leaderboard" | "board" | "stats" | "admin";

export function BingoPage() {
  const { user, isAdmin } = useAuth();
  const [view, setView] = useState<View>("leaderboard");
  const [board, setBoard] = useState<BoardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The change stamp of the board currently on screen, and the version it was
  // fetched as (null for a fresh, unversioned fetch), for the poll below to
  // compare against. Refs rather than state on purpose: the polling effect
  // reads them on every tick and must not be torn down and rebuilt each time
  // they move, which is the same reason that effect is keyed on `view` alone.
  const heldStampRef = useRef<string | null>(null);
  const heldVersionRef = useRef<string | null>(null);
  // Read by loadBoard, which the polling effect captures once per `view`.
  const isAdminRef = useRef(isAdmin);
  useEffect(() => {
    isAdminRef.current = isAdmin;
  }, [isAdmin]);
  const [uploadingTileId, setUploadingTileId] = useState<number | null>(null);
  // Only ever set by the user actually clicking a team tab. The default is
  // derived below rather than stored, because the two things it depends on
  // (the session, for "my team", and the board, for "some team") arrive
  // independently and in no guaranteed order — seeding state from whichever
  // landed first meant a slow session load left you looking at some other
  // team's board with no way to tell that wasn't deliberate.
  const [pickedTeamId, setPickedTeamId] = useState<number | null>(null);

  // Keep the board live while somebody is actually looking at it.
  //
  // This page used to fetch once on load and then sit there, so your own
  // submissions appeared instantly (those refetch on the spot) but a
  // teammate's never did until you reloaded - during an event, which is the
  // one time the board matters, it was quietly minutes out of date. A board
  // that doesn't move while you watch it is the whole reason people ask
  // whether something is broken.
  //
  // Cheap, because of two things. The response is cached at the edge for 20s
  // and is identical for every viewer, so a room full of people watching the
  // board costs about the same as one person watching it. And it stops dead
  // when the tab isn't visible - nobody needs a live board in a background
  // tab, and that is where most open tabs spend their time.
  // 60s, matching the plugin's cadence for members competing in an event, so
  // the whole system has one answer: things land within about a minute.
  //
  // Not faster, because faster buys nothing. The response is edge-cached for
  // 20s, so polling more often than that just hits the cache again - it
  // doubles the request count for no reduction in server work and no
  // difference anyone can perceive mid-drop.
  const BOARD_POLL_MS = 60_000;
  useEffect(() => {
    if (view === "admin") return;

    let timer: number | undefined;
    let lastInteraction = Date.now();

    // A visible tab isn't the same as a watched one. Someone parking the board
    // on a second monitor and going to bed would otherwise poll all night, so
    // polling stops after a spell of no input and picks straight back up on
    // the next one - by which point they get a fresh board anyway.
    const IDLE_CUTOFF_MS = 15 * 60_000;
    const noteInteraction = () => {
      const wasIdle = Date.now() - lastInteraction > IDLE_CUTOFF_MS;
      lastInteraction = Date.now();
      if (wasIdle) reloadBoard();
    };

    // Ask the cheap marker-backed endpoint whether anything actually moved
    // before paying for a whole board.
    //
    // This tick used to re-fetch the full board unconditionally, which meant a
    // single open tab rendered every tile, team and submission out of Postgres
    // once a minute for as long as it stayed open, almost always to produce a
    // byte-identical board. That is the site's most expensive response, and at
    // one a minute it never let the database go the 5 unbroken minutes it needs
    // to suspend, so one forgotten tab kept the compute billing around the
    // clock. The status check costs no database time at all, and on the ticks
    // where something genuinely did change the board still arrives in the same
    // minute it always did. Any failure falls through to a plain reload rather
    // than leaving the board frozen.
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastInteraction > IDLE_CUTOFF_MS) return;
      let status: BoardStatus | null = null;
      try {
        status = await fetchBoardStatus();
      } catch {
        // Fall through and just reload.
      }
      if (status && !statusNeedsReload(status)) return;
      void loadBoard(status?.boardVersion ?? null);
    };

    const start = () => {
      window.clearInterval(timer);
      timer = window.setInterval(tick, BOARD_POLL_MS);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        // Coming back to the tab should show the current board straight away,
        // not whatever it was showing when it was hidden.
        reloadBoard();
        start();
      } else {
        window.clearInterval(timer);
      }
    };

    const interactionEvents = ["pointerdown", "keydown", "scroll"] as const;

    // This effect re-runs on every `view` change (see the dependency array
    // below), including switching *into* Board from Admin or Leaderboard -
    // that used to only restart the 60s timer, not fetch anything, so an
    // admin who'd just approved something and switched tabs to check still
    // saw whatever was cached from before they left, for up to another full
    // minute. Fetching immediately here is the same "don't make someone wait
    // on a stale view" reasoning as onVisibility's reload below.
    if (document.visibilityState === "visible") {
      reloadBoard();
      start();
    }
    document.addEventListener("visibilitychange", onVisibility);
    for (const evt of interactionEvents) {
      window.addEventListener(evt, noteInteraction, { passive: true });
    }
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      for (const evt of interactionEvents) {
        window.removeEventListener(evt, noteInteraction);
      }
    };
    // Deliberately keyed on `view` alone: reloadBoard is redefined every
    // render, so depending on it would tear down and rebuild the interval on
    // every render, which is exactly what this must not do.
  }, [view]);
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [reviewQueue, setReviewQueue] = useState<ReviewQueue | null>(null);
  // Review-queue narrowing — at a 200-person clan's scale the flat pending
  // list can span every team and every tile at once, so an admin needs a way
  // to focus. "grouped" (default) matches api/admin/submissions.ts's own
  // default order (tile then team, best for spotting duplicates); "oldest"
  // ignores grouping for clearing a launch-day backlog fastest.
  const [submissionTeamFilter, setSubmissionTeamFilter] = useState<
    number | null
  >(null);
  const [submissionTileFilter, setSubmissionTileFilter] = useState<
    number | null
  >(null);
  const [submissionSort, setSubmissionSort] = useState<"grouped" | "oldest">(
    "grouped",
  );

  // Which team is "mine" comes from the session, not from the board response:
  // the board is now one cached copy shared by every viewer (see getBoard in
  // api/board.ts), so it can't carry anything per-viewer.
  const myTeamId = user?.team?.id ?? null;

  // Whether the status check describes a board other than the one on screen.
  // The status is CDN-cached until the board changes (api/_lib/board-cache.ts),
  // so right after this viewer's own fresh reload it can briefly still
  // describe the state from before it: a stamp older than the one held is that
  // lag, not a change, and following it would put the pre-submission board
  // back on screen.
  function statusNeedsReload(status: BoardStatus): boolean {
    if (status.boardVersion && status.boardVersion === heldVersionRef.current) {
      return false;
    }
    if (isOlderStamp(status.boardChangedAt, heldStampRef.current)) return false;
    if (!status.boardVersion) {
      return status.boardChangedAt !== heldStampRef.current;
    }
    return true;
  }

  function applyBoard(data: BoardData, version: string | null) {
    // Same reasoning as statusNeedsReload: never replace a board with an older one.
    if (isOlderStamp(data.boardChangedAt, heldStampRef.current)) return;
    setBoard(data);
    heldStampRef.current = data.boardChangedAt ?? null;
    heldVersionRef.current = version;
  }

  function handleLoadError(err: unknown) {
    if (import.meta.env.DEV) {
      setBoard(PLACEHOLDER_BOARD);
      return;
    }
    setError(err instanceof Error ? err.message : "Failed to load board");
  }

  // By version: a versioned board is cached at the CDN until the board next
  // changes, so however many people open this page it is rendered once per
  // change. Without a version (the status check failed) it falls back to the
  // short-lived unversioned copy.
  //
  // An admin looking at a board that isn't public yet is the one exception:
  // the shared copy is the "hidden" placeholder every non-admin gets, so an
  // admin who receives it asks again uncached, which the server answers with
  // the real board and keeps out of the shared cache.
  async function loadBoard(version: string | null) {
    try {
      const data = await fetchBoard({ version });
      if (data.hidden && isAdminRef.current) {
        applyBoard(await fetchBoard({ fresh: true }), null);
        return;
      }
      applyBoard(data, version);
    } catch (err) {
      handleLoadError(err);
    }
  }

  // `fresh` right after this viewer's own submission or review: skips every
  // cache, so what they just did is on screen immediately.
  async function reloadBoard(fresh = false) {
    if (fresh) {
      try {
        const data = await fetchBoard({ fresh: true });
        applyBoard(data, null);
        return data;
      } catch (err) {
        handleLoadError(err);
      }
      return null;
    }
    const status = await fetchBoardStatus().catch(() => null);
    await loadBoard(status?.boardVersion ?? null);
    return null;
  }

  // Re-fetch whenever the active tab changes, not just on first load — the
  // Admin Panel tab mutates teams/members/tiles state, so switching back to
  // Leaderboard/Board needs a fresh fetch to see it.
  useEffect(() => {
    void reloadBoard();
  }, [view]);

  async function reloadSubmissions() {
    if (!isAdmin) {
      await Promise.resolve(null).then(setReviewQueue);
      return;
    }
    await fetchAdminSubmissions("pending", {
      teamId: submissionTeamFilter ?? undefined,
      tileId: submissionTileFilter ?? undefined,
      sort: submissionSort,
    })
      .then(setReviewQueue)
      .catch(() =>
        setReviewQueue(import.meta.env.DEV ? PLACEHOLDER_REVIEW_QUEUE : null),
      );
  }

  useEffect(() => {
    void reloadSubmissions();
  }, [
    isAdmin,
    view,
    submissionTeamFilter,
    submissionTileFilter,
    submissionSort,
  ]);

  // Options for the review-queue filters, derived from the board already on
  // hand rather than a separate admin/teams or admin/tiles fetch — every
  // team carries the same tile set, so any one team's tiles name them all.
  const submissionTeamOptions = board?.teams ?? [];
  const submissionTileOptions = board?.teams?.[0]?.tiles ?? [];

  async function handleSubmitProof(
    tileId: number,
    file: File,
    itemId?: number,
  ) {
    setUploadingTileId(tileId);
    setError(null);
    try {
      await submitTileProof(tileId, file, itemId);
      reloadBoard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit proof");
      throw err;
    } finally {
      setUploadingTileId(null);
    }
  }

  async function handleReview(
    id: number,
    decision: ReviewDecision,
    itemId?: number,
  ) {
    setError(null);
    try {
      await reviewSubmission(id, decision, itemId);
      void reloadBoard(true)
        .then((after) => after && board && prepareKills(board.teams, after.teams))
        .catch((err) => console.error("Failed to prepare the stats:", err));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to review submission",
      );
    }
    // Also after a refusal: that mostly means somebody else got there first,
    // so what's on screen is out of date. Awaited so the row's buttons stay
    // off until it has left the list.
    await reloadSubmissions();
  }

  if (error && !board) {
    return (
      <>
        <SiteHeader />
        <div className="page">
          <div className="page-head">
            <div className="page-eyebrow">Clan Event</div>
            <h1 className="page-title">Bingo</h1>
            <p className="page-sub">
              There was a problem loading the bingo board.
            </p>
          </div>
          <div className="admin-error">{error}</div>
        </div>
        <SiteFooter />
      </>
    );
  }

  if (!board) {
    return (
      <>
        <SiteHeader />
        <div className="page">
          <div className="page-head">
            <div className="page-eyebrow">Clan Event</div>
            <h1 className="page-title">Bingo</h1>
          </div>
          <p className="page-sub">Loading…</p>
        </div>
        <SiteFooter />
      </>
    );
  }

  const boardTeamId = pickedTeamId ?? myTeamId;
  const boardTeam =
    board.teams.find((t) => t.id === boardTeamId) ?? board.teams[0] ?? null;
  const selectedTile =
    boardTeam?.tiles.find((t) => t.tileId === selectedTileId) ?? null;
  const canSubmitToBoardTeam = !!boardTeam && boardTeam.id === myTeamId;

  return (
    <>
      <SiteHeader />

      <div className="page">
        <div className="page-head">
          <div className="page-head-row">
            <div className="page-head-text">
              <div className="page-eyebrow">Clan Event</div>
              <h1 className="page-title">{board.config.name}</h1>
              <p className="page-sub">
                First team to complete every tile on their board wins. Click a
                tile to see exactly what it needs, who's contributed, and to
                submit proof.
              </p>
            </div>
          </div>
        </div>

        <div className="bingo-tabs">
          <button
            type="button"
            className={`bingo-tab${view === "leaderboard" ? " active" : ""}`}
            onClick={() => setView("leaderboard")}
          >
            LEADERBOARD
          </button>
          <button
            type="button"
            className={`bingo-tab${view === "board" ? " active" : ""}`}
            onClick={() => setView("board")}
          >
            BOARD
          </button>
          <button
            type="button"
            className={`bingo-tab${view === "stats" ? " active" : ""}`}
            onClick={() => setView("stats")}
          >
            STATS
          </button>
          {isAdmin && (
            <button
              type="button"
              className={`bingo-tab${view === "admin" ? " active" : ""}`}
              onClick={() => setView("admin")}
            >
              ADMIN REVIEW
              {reviewQueue && reviewQueue.submissions.length > 0 && (
                <span className="bingo-tab-badge">{reviewQueue.submissions.length}</span>
              )}
            </button>
          )}
          {view === "leaderboard" && !board.hidden && <BingoTimer />}
        </div>

        {error && <div className="admin-error">{error}</div>}

        {view === "leaderboard" && (
          <>
            <div className="bingo-teams-grid">
              {board.teams.map((team) => (
                <TeamCard key={team.id} team={team} />
              ))}
              {board.teams.length === 0 && (
                <div className="admin-empty">
                  {board.hidden ? "No bingo running right now." : "No teams yet."}
                </div>
              )}
            </div>
            <LatestDrops teams={board.teams} onOpenLightbox={setLightboxUrl} />
          </>
        )}

        {view === "stats" && (
          <BingoStats teams={board.teams} onOpenLightbox={setLightboxUrl} />
        )}

        {view === "board" && !boardTeam && (
          <div className="bingo-admin-empty">
            {board.hidden
              ? "No bingo running right now."
              : "No teams have been created yet."}
          </div>
        )}

        {view === "board" && boardTeam && (
          <>
            <div className="bingo-board-head">
              <div>
                <div className="bingo-board-title">
                  {possessive(boardTeam.name)} Board
                </div>
              </div>
              <div className="bingo-board-head-stat">
                <div className="bingo-board-head-track">
                  <div
                    className="bingo-board-head-fill"
                    style={{
                      width: `${boardTeam.pct}%`,
                      background: boardTeam.accentColor,
                    }}
                  />
                </div>
                <div
                  className="bingo-board-head-count"
                  style={{ color: boardTeam.accentColor }}
                >
                  {boardTeam.completeCount} / {boardTeam.totalTiles}
                </div>
                <div className="bingo-board-head-label">TILES COMPLETE</div>
              </div>
            </div>

            <div className="bingo-team-switcher">
              {board.teams.map((team) => (
                <button
                  key={team.id}
                  type="button"
                  className={`bingo-team-pill${team.id === boardTeam.id ? " active" : ""}`}
                  onClick={() => {
                    setPickedTeamId(team.id);
                    setSelectedTileId(null);
                  }}
                >
                  <span
                    className="bingo-team-pill-dot"
                    style={{ background: team.accentColor }}
                  />
                  {team.name}
                </button>
              ))}
            </div>

            <div className="bingo-board-layout">
              <div
                className="bingo-tiles-grid"
                style={{
                  gridTemplateColumns: `repeat(${board.config.size}, 1fr)`,
                }}
              >
                {boardTeam.tiles.map((tile) => (
                  <TileFace
                    key={tile.tileId}
                    tile={tile}
                    isSelected={tile.tileId === selectedTileId}
                    isUploading={uploadingTileId === tile.tileId}
                    onClick={() => setSelectedTileId(tile.tileId)}
                  />
                ))}
              </div>

              <div className="bingo-sidebar">
                <TileDetailPanel
                  tile={selectedTile}
                  accentColor={boardTeam.accentColor}
                  canSubmit={canSubmitToBoardTeam}
                  isLoggedIn={!!user}
                  viewingTeamName={boardTeam.name}
                  isUploading={uploadingTileId === selectedTile?.tileId}
                  onSubmit={async (file, itemId) => {
                    if (!selectedTile) return;
                    await handleSubmitProof(selectedTile.tileId, file, itemId);
                  }}
                  onOpenLightbox={setLightboxUrl}
                />
              </div>
            </div>
          </>
        )}

        {view === "admin" && isAdmin && (
          <>
            <div className="bingo-admin-filters">
              <select
                className="admin-select"
                value={submissionTeamFilter ?? ""}
                onChange={(e) =>
                  setSubmissionTeamFilter(
                    e.target.value ? Number(e.target.value) : null,
                  )
                }
                aria-label="Filter by team"
              >
                <option value="">All teams</option>
                {submissionTeamOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                className="admin-select"
                value={submissionTileFilter ?? ""}
                onChange={(e) =>
                  setSubmissionTileFilter(
                    e.target.value ? Number(e.target.value) : null,
                  )
                }
                aria-label="Filter by tile"
              >
                <option value="">All tiles</option>
                {submissionTileOptions.map((t) => (
                  <option key={t.tileId} value={t.tileId}>
                    {t.name}
                  </option>
                ))}
              </select>
              <div className="bingo-admin-sort-toggle">
                <button
                  type="button"
                  className={
                    submissionSort === "grouped"
                      ? "admin-btn-primary"
                      : "admin-btn-ghost"
                  }
                  onClick={() => setSubmissionSort("grouped")}
                >
                  Grouped
                </button>
                <button
                  type="button"
                  className={
                    submissionSort === "oldest"
                      ? "admin-btn-primary"
                      : "admin-btn-ghost"
                  }
                  onClick={() => setSubmissionSort("oldest")}
                >
                  Oldest first
                </button>
              </div>
            </div>
            <AdminReview
              submissions={reviewQueue?.submissions ?? null}
              approvedWithoutItem={reviewQueue?.approvedWithoutItem ?? []}
              recentlyApproved={reviewQueue?.recentlyApproved ?? []}
              sort={submissionSort}
              onReview={handleReview}
              onOpenLightbox={setLightboxUrl}
            />
          </>
        )}
      </div>

      {lightboxUrl && (
        <Lightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />
      )}

      <SiteFooter />
    </>
  );
}
