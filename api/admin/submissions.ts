import type { VercelRequest, VercelResponse } from "@vercel/node";
import { sql } from "../_lib/db.js";
import { requireAdmin } from "../_lib/auth.js";
import { withErrorHandling } from "../_lib/handler.js";
import { evaluateItemRequirements, parseItemRequirements } from "../_lib/board.js";
import {
  limitsForItem,
  splitReserves,
  type ItemLimit,
  type LimitedTile,
} from "../_lib/item-limits.js";
import { notifyBoardChanged } from "../_lib/board-cache.js";
import { deriveTileIconUrl, itemIconUrl } from "../_lib/icons.js";

// Fired on approval, not submission — a rejected screenshot (wrong item,
// duplicate) should never have hit the channel in the first place. Failure
// here is logged and swallowed rather than surfaced to the admin: a Discord
// outage or missing webhook config shouldn't block the actual approval,
// which already succeeded in the database by the time this runs.
async function postBingoDropWebhook(submissionId: number) {
  const webhookUrl = process.env.DISCORD_BINGO_WEBHOOK_URL;
  if (!webhookUrl) return;

  try {
    const rows = await sql`
      SELECT s.proof_url, s.item_id, t.name AS team_name, ti.name AS tile_name,
             ti.icon_url, ti.item_ids,
             u.discord_global_name, u.discord_username, u.runescape_name
      FROM submissions s
      JOIN teams t ON t.id = s.team_id
      JOIN tiles ti ON ti.id = s.tile_id
      LEFT JOIN users u ON u.id = s.submitted_by
      WHERE s.id = ${submissionId}`;
    const row = rows[0];
    if (!row) return;

    const submittedBy =
      row.runescape_name ?? row.discord_global_name ?? row.discord_username ?? "Unknown";
    // The exact item this submission was for is the most relevant picture for
    // a "you got X" notification — fall back to the tile's own derived icon
    // (same as the board/review queue) only when that isn't known.
    const thumbnail = row.item_id
      ? itemIconUrl(row.item_id)
      : deriveTileIconUrl({
          itemIds: (row.item_ids ?? []) as number[],
          goalKind: "item",
          goalKey: "",
          legacyIconUrl: row.icon_url ?? "",
        });
    // Only link when we actually have an RSN — the site's profile page
    // resolves ?rsn= against the clan's WOM roster, so linking a Discord
    // display-name fallback would just 404.
    const profileUrl = row.runescape_name
      ? `https://timeserved.vercel.app/profile?${new URLSearchParams({ rsn: row.runescape_name })}`
      : undefined;

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [
          {
            author: { name: submittedBy, url: profileUrl },
            description: `Completed **${row.tile_name}** for **${row.team_name}**`,
            color: 0x5fbf6a,
            thumbnail: thumbnail ? { url: thumbnail } : undefined,
            image: row.proof_url ? { url: row.proof_url } : undefined,
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
    if (!res.ok) {
      console.error(`Bingo drop webhook returned ${res.status}: ${await res.text()}`);
    }
  } catch (err) {
    console.error("Failed to post bingo drop webhook:", err);
  }
}

/** How many approvals the review screen lists for undoing one. */
const RECENTLY_APPROVED_LIMIT = 20;

async function listSubmissions(req: VercelRequest, res: VercelResponse) {
  const status =
    typeof req.query.status === "string" ? req.query.status : "pending";

  // Optional narrowing for a 200-person clan's worth of pending submissions —
  // without these an admin has no way to focus on just their own team or a
  // single tile. Passed as nullable params (rather than composing the WHERE
  // clause dynamically) so this stays one plain tagged-template query either
  // way.
  const rawTeamId = Number(req.query.teamId);
  const teamId = Number.isInteger(rawTeamId) && rawTeamId > 0 ? rawTeamId : null;
  const rawTileId = Number(req.query.tileId);
  const tileId = Number.isInteger(rawTileId) && rawTileId > 0 ? rawTileId : null;

  // Two full, literal queries rather than a dynamically-composed ORDER BY —
  // Postgres can't parameterize which column to sort by, and the `sql`
  // tagged template executes eagerly (it's not a lazy fragment builder), so
  // a shared partial template can't be embedded in either. Default groups by
  // tile then team (so an admin can compare every submission on the same
  // tile+team together, the unit that actually matters for spotting
  // duplicates); `sort=oldest` ignores grouping for "clear the backlog in
  // the order it arrived," useful right after a launch-day submission rush.
  const rows =
    req.query.sort === "oldest"
      ? await sql`
        SELECT s.id, s.status, s.proof_url, s.created_at, s.item_id,
               s.team_id, s.tile_id,
               t.name AS team_name, ti.name AS tile_name, ti.icon_url,
               ti.item_ids,
               ti.require_unique_items, ti.item_requirements,
               u.discord_username, u.discord_global_name, u.runescape_name
        FROM submissions s
        JOIN teams t ON t.id = s.team_id
        JOIN tiles ti ON ti.id = s.tile_id
        LEFT JOIN users u ON u.id = s.submitted_by
        WHERE s.status = ${status}
          AND (${teamId}::bigint IS NULL OR s.team_id = ${teamId})
          AND (${tileId}::bigint IS NULL OR s.tile_id = ${tileId})
        ORDER BY s.created_at ASC, s.id ASC`
      : await sql`
        SELECT s.id, s.status, s.proof_url, s.created_at, s.item_id,
               s.team_id, s.tile_id,
               t.name AS team_name, ti.name AS tile_name, ti.icon_url,
               ti.item_ids,
               ti.require_unique_items, ti.item_requirements,
               u.discord_username, u.discord_global_name, u.runescape_name
        FROM submissions s
        JOIN teams t ON t.id = s.team_id
        JOIN tiles ti ON ti.id = s.tile_id
        LEFT JOIN users u ON u.id = s.submitted_by
        WHERE s.status = ${status}
          AND (${teamId}::bigint IS NULL OR s.team_id = ${teamId})
          AND (${tileId}::bigint IS NULL OR s.tile_id = ${tileId})
        ORDER BY ti.name ASC, t.name ASC, s.created_at ASC, s.id ASC`;

  // Which items each team already has approved per tile: what decides whether
  // a pending drop still counts, and what the item picker greys out.
  const approvedRows = await sql`
    SELECT team_id, tile_id, item_id, COUNT(*)::int AS count
    FROM submissions
    WHERE status = 'approved' AND item_id IS NOT NULL
    GROUP BY team_id, tile_id, item_id`;
  const approvedByTeamTile = new Map<string, Map<number, number>>();
  for (const r of approvedRows) {
    const key = `${r.team_id}:${r.tile_id}`;
    const counts = approvedByTeamTile.get(key) ?? new Map<number, number>();
    counts.set(r.item_id, r.count);
    approvedByTeamTile.set(key, counts);
  }
  const countsFor = (r: Record<string, unknown>) =>
    approvedByTeamTile.get(`${r.team_id}:${r.tile_id}`) ??
    new Map<number, number>();

  const toSubmission = (r: Record<string, unknown>) => {
    const tile = limitedTile(r);
    const counts = countsFor(r);
    const itemId = r.item_id as number | null;
    const itemIds = (r.item_ids ?? []) as number[];
    return {
      id: r.id,
      status: r.status,
      proofUrl: r.proof_url,
      teamId: r.team_id,
      tileId: r.tile_id,
      teamName: r.team_name,
      tileName: r.tile_name,
      iconUrl: deriveTileIconUrl({
        itemIds,
        goalKind: "item",
        goalKey: "",
        legacyIconUrl: (r.icon_url as string | null) ?? "",
      }),
      requireUniqueItems: tile.requireUniqueItems,
      tileItemIds: itemIds,
      // Set by the plugin, by the player's own pick on a manual upload, or by
      // an admin during review.
      itemId,
      uploadedByHand: !isPluginProof(r.proof_url as string | null),
      alreadyApprovedItemIds: Array.from(counts.keys()),
      // Present only for tiles using the richer item_requirements model —
      // null for every tile still on the flat item_ids/required_count model.
      itemRequirementsStatus: tile.itemRequirements
        ? evaluateItemRequirements(tile.itemRequirements, counts)
        : null,
      submittedBy:
        r.runescape_name ??
        r.discord_global_name ??
        r.discord_username ??
        "Unknown",
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at ?? null,
      reviewedBy: r.reviewer_name ?? null,
    };
  };

  // Later drops of an item that is still being reviewed stay out of the queue
  // until that review is done - see splitReserves.
  const hidden = new Set<unknown>();
  if (status === "pending") {
    const byTeamTile = new Map<string, Record<string, unknown>[]>();
    for (const r of rows) {
      const key = `${r.team_id}:${r.tile_id}`;
      byTeamTile.set(key, [...(byTeamTile.get(key) ?? []), r]);
    }
    for (const group of byTeamTile.values()) {
      const { reserves } = splitReserves(
        limitedTile(group[0]),
        countsFor(group[0]),
        // Both sort orders list one team's submissions on a tile oldest first.
        group.map((r) => ({ id: r.id, itemId: r.item_id as number | null })),
      );
      for (const r of reserves) hidden.add(r.id);
    }
  }

  // Approved before a manual upload had to say which item it shows. Until
  // somebody fills that in, a second copy of the same item can't be spotted.
  const untaggedRows =
    status === "pending"
      ? await sql`
        SELECT s.id, s.status, s.proof_url, s.created_at, s.item_id,
               s.team_id, s.tile_id,
               t.name AS team_name, ti.name AS tile_name, ti.icon_url,
               ti.item_ids,
               ti.require_unique_items, ti.item_requirements,
               u.discord_username, u.discord_global_name, u.runescape_name
        FROM submissions s
        JOIN teams t ON t.id = s.team_id
        JOIN tiles ti ON ti.id = s.tile_id
        LEFT JOIN users u ON u.id = s.submitted_by
        WHERE s.status = 'approved' AND s.item_id IS NULL
          AND ti.require_unique_items AND ti.item_requirements IS NULL
          AND cardinality(ti.item_ids) > 0
          AND (${teamId}::bigint IS NULL OR s.team_id = ${teamId})
          AND (${tileId}::bigint IS NULL OR s.tile_id = ${tileId})
        ORDER BY ti.name ASC, t.name ASC, s.created_at ASC, s.id ASC`
      : [];

  // For undoing a misclick. The ones above have their own list already.
  const recentRows =
    status === "pending"
      ? await sql`
        SELECT s.id, s.status, s.proof_url, s.created_at, s.item_id,
               s.team_id, s.tile_id, s.reviewed_at,
               t.name AS team_name, ti.name AS tile_name, ti.icon_url,
               ti.item_ids,
               ti.require_unique_items, ti.item_requirements,
               u.discord_username, u.discord_global_name, u.runescape_name,
               COALESCE(a.runescape_name, a.discord_global_name,
                        a.discord_username) AS reviewer_name
        FROM submissions s
        JOIN teams t ON t.id = s.team_id
        JOIN tiles ti ON ti.id = s.tile_id
        LEFT JOIN users u ON u.id = s.submitted_by
        LEFT JOIN users a ON a.id = s.reviewed_by
        WHERE s.status = 'approved'
          AND NOT (s.item_id IS NULL
            AND ti.require_unique_items AND ti.item_requirements IS NULL
            AND cardinality(ti.item_ids) > 0)
          AND (${teamId}::bigint IS NULL OR s.team_id = ${teamId})
          AND (${tileId}::bigint IS NULL OR s.tile_id = ${tileId})
        ORDER BY s.reviewed_at DESC NULLS LAST, s.id DESC
        LIMIT ${RECENTLY_APPROVED_LIMIT}`
      : [];

  res.status(200).json({
    submissions: rows.filter((r) => !hidden.has(r.id)).map(toSubmission),
    approvedWithoutItem: untaggedRows.map(toSubmission),
    recentlyApproved: recentRows.map(toSubmission),
  });
}

function limitedTile(r: Record<string, unknown>): LimitedTile {
  return {
    requireUniqueItems: Boolean(r.require_unique_items),
    itemRequirements: parseItemRequirements(r.item_requirements),
  };
}

/** The plugin's uploads are named by submitPluginProof in api/board.ts. */
function isPluginProof(proofUrl: string | null): boolean {
  return proofUrl?.includes("/proofs/plugin-") ?? false;
}

/**
 * Every item whose fate depends on `itemId` being approved, with its limits:
 * the ones approveItem has to look at when closing duplicates.
 */
function relatedItemLimits(
  tile: LimitedTile,
  itemId: number,
): { itemId: number; limits: ItemLimit[] }[] {
  const ids = new Set(
    (limitsForItem(tile, itemId) ?? []).flatMap((l) => l.itemIds),
  );
  return Array.from(ids, (id) => ({
    itemId: id,
    limits: limitsForItem(tile, id) ?? [],
  }));
}

/**
 * Marks a submission approved for `itemId`, unless the team already has all
 * of that item the tile can use, and closes the pending drops that no longer
 * count because of it.
 *
 * One transaction behind a lock per team and tile, so two admins approving
 * the same item for one team at the same moment can't both succeed: the second
 * waits, then sees the first one's approval.
 */
async function approveItem(opts: {
  id: number;
  from: "pending" | "approved";
  adminId: number;
  teamId: number;
  tileId: number;
  tile: LimitedTile;
  itemId: number;
}): Promise<{ approved: boolean; closedIds: number[] }> {
  const limits = JSON.stringify(limitsForItem(opts.tile, opts.itemId));
  const related = JSON.stringify(relatedItemLimits(opts.tile, opts.itemId));
  const [, approved, closed] = await sql.transaction(
    [
      sql`SELECT pg_advisory_xact_lock(${opts.teamId}::int, ${opts.tileId}::int)`,
      sql`
        UPDATE submissions s
        SET status = 'approved', reviewed_by = ${opts.adminId},
            reviewed_at = now(), item_id = ${opts.itemId}::int
        WHERE s.id = ${opts.id} AND s.status = ${opts.from}
          AND (${opts.from} = 'pending' OR s.item_id IS NULL)
          AND (jsonb_typeof(${limits}::jsonb) = 'null' OR EXISTS (
            SELECT 1
            FROM jsonb_array_elements(NULLIF(${limits}::jsonb, 'null'::jsonb)) l
            WHERE (
              SELECT COUNT(*) FROM submissions a
              WHERE a.team_id = s.team_id AND a.tile_id = s.tile_id
                AND a.status = 'approved'
                AND l->'itemIds' @> to_jsonb(a.item_id)
            ) < (l->>'requiredAmount')::int
          ))
        RETURNING s.id`,
      // The duplicates. reviewed_by stays empty, which is what tells these
      // apart from a real rejection (see getBoard in api/board.ts).
      sql`
        UPDATE submissions p
        SET status = 'rejected', reviewed_by = NULL, reviewed_at = now()
        FROM jsonb_array_elements(${related}::jsonb) i
        WHERE p.team_id = ${opts.teamId} AND p.tile_id = ${opts.tileId}
          AND p.status = 'pending' AND p.item_id = (i->>'itemId')::int
          AND NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(i->'limits') l
            WHERE (
              SELECT COUNT(*) FROM submissions a
              WHERE a.team_id = p.team_id AND a.tile_id = p.tile_id
                AND a.status = 'approved'
                AND l->'itemIds' @> to_jsonb(a.item_id)
            ) < (l->>'requiredAmount')::int
          )
        RETURNING p.id`,
    ],
    { isolationLevel: "ReadCommitted" },
  );
  return {
    approved: approved.length > 0,
    closedIds: closed.map((r) => Number(r.id)),
  };
}

/**
 * Puts an approved submission back up for review, together with the drops
 * approveItem closed as its duplicates and that could count again now: once
 * this one is rejected, one of those may be the real one. Until then
 * splitReserves keeps them out of the queue.
 */
async function reopenSubmission(id: number): Promise<boolean> {
  const rows = await sql`
    SELECT s.team_id, s.tile_id, s.item_id,
           t.require_unique_items, t.item_requirements
    FROM submissions s JOIN tiles t ON t.id = s.tile_id
    WHERE s.id = ${id} AND s.status = 'approved'`;
  const sub = rows[0];
  if (!sub) return false;
  const related = JSON.stringify(
    sub.item_id === null
      ? []
      : relatedItemLimits(limitedTile(sub), sub.item_id as number),
  );
  // The same lock as approveItem, so this can't cross an approval halfway.
  const [, reopened] = await sql.transaction(
    [
      sql`SELECT pg_advisory_xact_lock(${sub.team_id}::int, ${sub.tile_id}::int)`,
      sql`
        UPDATE submissions
        SET status = 'pending', reviewed_by = NULL, reviewed_at = NULL
        WHERE id = ${id} AND status = 'approved'
        RETURNING id`,
      sql`
        UPDATE submissions d
        SET status = 'pending', reviewed_at = NULL
        FROM jsonb_array_elements(${related}::jsonb) i
        WHERE d.team_id = ${sub.team_id} AND d.tile_id = ${sub.tile_id}
          AND d.status = 'rejected' AND d.reviewed_by IS NULL
          AND d.item_id = (i->>'itemId')::int
          AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(i->'limits') l
            WHERE (
              SELECT COUNT(*) FROM submissions a
              WHERE a.team_id = d.team_id AND a.tile_id = d.tile_id
                AND a.status = 'approved'
                AND l->'itemIds' @> to_jsonb(a.item_id)
            ) < (l->>'requiredAmount')::int
          )`,
    ],
    { isolationLevel: "ReadCommitted" },
  );
  return reopened.length > 0;
}

async function reviewSubmission(
  req: VercelRequest,
  res: VercelResponse,
  adminId: number,
) {
  const id = Number(req.body?.id);
  const decision = req.body?.decision;
  const rawItemId = Number(req.body?.itemId);
  const itemId = Number.isInteger(rawItemId) && rawItemId > 0 ? rawItemId : undefined;
  // "Other item" on a plain tile: also when something else was filled in.
  const isOtherItem = req.body?.itemId === 0;
  // "set-item" and "undo-approval" are only for approvals without an item.
  // "reopen" works on any approval.
  const DECISIONS = [
    "approved",
    "rejected",
    "set-item",
    "undo-approval",
    "reopen",
  ];
  if (!Number.isInteger(id) || !DECISIONS.includes(decision)) {
    res.status(400).json({
      error: "id and decision ('approved' | 'rejected') are required",
    });
    return;
  }

  if (decision === "rejected") {
    const rows = await sql`
      UPDATE submissions
      SET status = 'rejected', reviewed_by = ${adminId}, reviewed_at = now()
      WHERE id = ${id} AND status = 'pending'
      RETURNING id`;
    respondReviewed(res, rows.length > 0);
    return;
  }

  if (decision === "undo-approval") {
    const rows = await sql`
      UPDATE submissions
      SET status = 'rejected', reviewed_by = ${adminId}, reviewed_at = now()
      WHERE id = ${id} AND status = 'approved' AND item_id IS NULL
      RETURNING id`;
    respondReviewed(res, rows.length > 0);
    return;
  }

  if (decision === "reopen") {
    respondReviewed(res, await reopenSubmission(id));
    return;
  }

  const subRows = await sql`
    SELECT s.team_id, s.tile_id, s.item_id,
           t.item_ids, t.require_unique_items, t.item_requirements
    FROM submissions s JOIN tiles t ON t.id = s.tile_id
    WHERE s.id = ${id}`;
  const sub = subRows[0];
  if (!sub) {
    respondReviewed(res, false);
    return;
  }

  // A plain tile has no limit here on purpose, not even its required_count: a
  // real 6th drop on a 5-required tile used to be stuck pending forever.
  // Approving can only ever add credit, it can't un-complete a tile.
  const tile = limitedTile(sub);
  const itemIds = (sub.item_ids ?? []) as number[];
  const effectiveItemId = isOtherItem
    ? undefined
    : (itemId ?? (sub.item_id as number | null) ?? undefined);
  const isUniqueItemTile =
    tile.requireUniqueItems && !tile.itemRequirements && itemIds.length > 0;

  if (effectiveItemId === undefined) {
    if (tile.itemRequirements || isUniqueItemTile || decision === "set-item") {
      res.status(400).json({ error: "Pick which item this screenshot shows first" });
      return;
    }
    const rows = await sql`
      UPDATE submissions
      SET status = 'approved', reviewed_by = ${adminId}, reviewed_at = now(),
          item_id = NULL
      WHERE id = ${id} AND status = 'pending'
      RETURNING id`;
    if (rows.length > 0) await postBingoDropWebhook(id);
    respondReviewed(res, rows.length > 0);
    return;
  }

  if (
    (tile.itemRequirements && !limitsForItem(tile, effectiveItemId)) ||
    (isUniqueItemTile && !itemIds.includes(effectiveItemId))
  ) {
    res.status(400).json({ error: "That item does not satisfy the requested tile" });
    return;
  }

  const { approved, closedIds } = await approveItem({
    id,
    from: decision === "set-item" ? "approved" : "pending",
    adminId,
    teamId: sub.team_id,
    tileId: sub.tile_id,
    tile,
    itemId: effectiveItemId,
  });

  if (!approved) {
    if (closedIds.includes(id)) {
      res.status(409).json({
        error:
          "This team already has that item approved, so this one was closed as a duplicate.",
      });
      return;
    }
    const now = await sql`SELECT status, item_id FROM submissions WHERE id = ${id}`;
    const stillOpen =
      decision === "set-item"
        ? now[0]?.status === "approved" && now[0]?.item_id === null
        : now[0]?.status === "pending";
    if (stillOpen) {
      res.status(409).json({
        error: "This team already has that item approved, so this one is a duplicate.",
      });
      return;
    }
    respondReviewed(res, false);
    return;
  }

  // Naming the item of an old approval isn't a new drop to announce.
  if (decision === "approved") await postBingoDropWebhook(id);
  respondReviewed(res, true);
}

function respondReviewed(res: VercelResponse, found: boolean) {
  if (found) {
    res.status(200).json({ ok: true });
  } else {
    res.status(404).json({ error: "Someone else already reviewed this submission" });
  }
}

// Listing pending submissions and reviewing them are combined into one
// function to stay under the Vercel Hobby plan's 12-function-per-deployment
// cap, dispatched by HTTP method.
export default withErrorHandling(async function handler(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return;

  if (req.method === "GET") {
    await listSubmissions(req, res);
    return;
  }

  if (req.method === "POST") {
    await reviewSubmission(req, res, admin.id);
    // An approval or rejection moves a tile, so every plugin holding a board
    // needs to learn it has changed. See _lib/board-cache.ts.
    await notifyBoardChanged();
    return;
  }

  res.status(405).json({ error: "Method not allowed" });
});
