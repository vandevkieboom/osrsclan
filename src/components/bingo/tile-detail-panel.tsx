import { useEffect, useState } from "react";
import {
  itemIconUrl,
  proofImageUrl,
  type BoardProof,
  type BoardTile,
} from "../../services/board";
import { useItemNames } from "../../hooks/useItemNames";
import { initialsOf } from "./bingo-helpers";
import { buildItemOptions } from "./item-options";
import { ItemRequirementsProgress } from "./item-requirements-progress";
import { ItemSelect } from "./item-select";

/** The corner icon on a screenshot, in the style of the board's own tiles. */
const PROOF_BADGES: Partial<Record<BoardProof["status"], string>> = {
  approved: "✓",
  pending: "⏳",
  rejected: "✕",
};

/** Real drops of something the team already had, one entry per player and item. */
function groupExtraDrops(proofs: BoardProof[]) {
  const groups = new Map<
    string,
    { key: string; first: BoardProof; count: number }
  >();
  for (const p of proofs) {
    if (p.status !== "duplicate") continue;
    const key = `${p.submittedBy}:${p.itemId}`;
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { key, first: p, count: 1 });
  }
  return [...groups.values()];
}

function ProofAvatar({ proof }: { proof: BoardProof }) {
  return proof.submittedByAvatarUrl ? (
    <img
      src={proof.submittedByAvatarUrl}
      alt=""
      className="bingo-detail-contributor-avatar"
    />
  ) : (
    <span className="bingo-detail-contributor-avatar">
      {initialsOf(proof.submittedBy ?? "?")}
    </span>
  );
}

function ProofList({
  proofs,
  itemName,
  onOpenLightbox,
}: {
  proofs: BoardProof[];
  /** Null on a tile without an item list, where there is no item to name. */
  itemName: ((itemId: number) => string) | null;
  onOpenLightbox: (url: string) => void;
}) {
  return (
    <div className="bingo-detail-contributors">
      {proofs.map((p) => (
        <button
          key={p.id}
          type="button"
          className="bingo-detail-contributor"
          data-tooltip="Open screenshot"
          onClick={() => p.proofUrl && onOpenLightbox(p.proofUrl)}
        >
          <ProofAvatar proof={p} />
          <div className="bingo-detail-contributor-info">
            <div className="bingo-detail-contributor-name">
              {p.submittedBy ?? "Unknown"}
            </div>
            {itemName && (
              <div
                className={`bingo-detail-contributor-item${p.itemId === null ? " bingo-detail-contributor-item--unknown" : ""}`}
              >
                {p.itemId === null ? "Item not specified" : itemName(p.itemId)}
              </div>
            )}
            <div className="bingo-detail-contributor-ts">
              {new Date(p.createdAt).toLocaleString()}
            </div>
          </div>
          <span className={`bingo-proof-pill bingo-proof-pill--${p.status}`}>
            {p.status}
          </span>
        </button>
      ))}
    </div>
  );
}

function ProofShots({
  proofs,
  onOpenLightbox,
}: {
  proofs: BoardProof[];
  onOpenLightbox: (url: string) => void;
}) {
  return (
    <div className="bingo-detail-screenshots">
      {proofs.map((p) => {
        const url = p.proofUrl;
        if (!url) return null;
        const label = `${p.submittedBy ?? "Unknown"}: ${p.status}`;
        return (
          <button
            key={p.id}
            type="button"
            className="bingo-detail-shot"
            data-tooltip={label}
            onClick={() => onOpenLightbox(url)}
          >
            <img
              src={proofImageUrl(url, "thumb")}
              alt={label}
              loading="lazy"
              decoding="async"
              className="bingo-detail-thumb"
            />
            <span
              className={`bingo-corner-badge bingo-corner-badge--${p.status}`}
              aria-hidden="true"
            >
              {PROOF_BADGES[p.status]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function TileDetailPanel({
  tile,
  accentColor,
  canSubmit,
  isLoggedIn,
  viewingTeamName,
  isUploading,
  onSubmit,
  onOpenLightbox,
}: {
  tile: BoardTile | null;
  accentColor: string;
  canSubmit: boolean;
  isLoggedIn: boolean;
  viewingTeamName: string;
  isUploading: boolean;
  onSubmit: (file: File, itemId?: number) => Promise<void>;
  onOpenLightbox: (url: string) => void;
}) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  // Which item this screenshot shows. Required only where that decides whether
  // it counts: advanced requirements, or each item only once. On a plain tile
  // just the amount matters, and a valid drop may not even be on the list (a
  // DT2 gold ring), so there it can be left empty.
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const hasItemList =
    !!tile && tile.goalKind === "item" && tile.itemIds.length > 0;
  const needsItemPick =
    hasItemList && (!!tile.itemRequirementsStatus || !!tile.approvedItemIds);
  const itemName = useItemNames(hasItemList);

  // A newly selected tile shouldn't carry over the previous tile's pending
  // (unsubmitted) screenshot choice.
  useEffect(() => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setSelectedItemId(null);
  }, [tile?.tileId]);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  if (!tile) {
    return (
      <div className="bingo-detail-card bingo-detail-card--empty">
        Click any tile to see what it needs, who's contributed, and to submit
        proof.
      </div>
    );
  }

  // Rejections and extra drops are kept visible, so nobody's upload just
  // vanishes, but apart from what the team actually has.
  const counted = tile.proofs.filter(
    (p) => p.status === "approved" || p.status === "pending",
  );
  const rejected = tile.proofs.filter((p) => p.status === "rejected");
  const extraDrops = groupExtraDrops(tile.proofs);

  const isItemGoal = tile.goalKind === "item";
  const pct = isItemGoal
    ? tile.requiredCount > 1
      ? Math.min(
          100,
          Math.round((tile.approvedCount / tile.requiredCount) * 100),
        )
      : 0
    : tile.goalTarget
      ? Math.min(100, Math.round(((tile.teamProgress ?? 0) / tile.goalTarget) * 100))
      : 0;

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  const itemOptions = hasItemList
    ? buildItemOptions(
        {
          itemRequirementsStatus: tile.itemRequirementsStatus,
          itemIds: tile.itemIds,
          usedUpItemIds: tile.approvedItemIds ?? [],
        },
        itemName,
      )
    : [];
  // Not just "something is picked": a teammate's drop can be approved while
  // this form is open.
  const hasUsableItem = itemOptions.some(
    (o) => o.itemId === selectedItemId && !o.full,
  );

  async function handleSubmit() {
    if (!selectedFile) return;
    if (needsItemPick && !hasUsableItem) return;
    try {
      await onSubmit(selectedFile, selectedItemId ?? undefined);
      setSelectedFile(null);
      setPreviewUrl(null);
      setSelectedItemId(null);
    } catch {
      // The parent already surfaces the error — keep the selection so the
      // user can retry without re-picking the file/item.
    }
  }

  return (
    <div className="bingo-detail-card">
      <div className="bingo-detail-name">{tile.name}</div>
      {tile.category && (
        <div className="bingo-detail-category">{tile.category}</div>
      )}
      {tile.description && (
        <div className="bingo-detail-description">{tile.description}</div>
      )}

      {/* Plain multi-item tiles ("any 7 of these 11 uniques") have no sets to
          break down — item_requirements-only ItemRequirementsProgress below
          doesn't apply — but the description alone still leaves someone
          guessing exactly which items qualify. A bare icon row (no names:
          there's nowhere a per-item name is even stored for a flat tile,
          only for item_requirements ones) is enough to recognize them at a
          glance without needing the full breakdown a set-based tile gets. */}
      {isItemGoal && !tile.itemRequirementsStatus && tile.itemIds.length > 0 && (
        <div className="bingo-detail-qualifying-items">
          {tile.itemIds.map((id) => {
            // Only where each item counts once. On any other tile a check mark
            // would wrongly say another one of the same can't be submitted.
            if (!tile.approvedItemIds) {
              return (
                <span
                  key={id}
                  data-tooltip={itemName(id)}
                  className="bingo-detail-qualifying-status"
                >
                  <img src={itemIconUrl(id)} alt={itemName(id)} className="bingo-detail-qualifying-icon" />
                </span>
              );
            }
            const have = tile.approvedItemIds.includes(id);
            const label = `${itemName(id)}: ${have ? "done" : "still needed"}`;
            return (
              <span
                key={id}
                data-tooltip={label}
                className={`bingo-detail-qualifying-status bingo-detail-qualifying-status--${have ? "have" : "needed"}`}
              >
                <img src={itemIconUrl(id)} alt={label} className="bingo-detail-qualifying-icon" />
                {have && (
                  <span
                    className="bingo-corner-badge bingo-corner-badge--approved"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                )}
              </span>
            );
          })}
        </div>
      )}

      {isItemGoal && tile.itemRequirementsStatus ? (
        // A tile using item_requirements (AND/OR item conditions — see
        // db/schema.sql) decides completeness per-group, not by counting
        // approved submissions against the tile's flat requiredCount — that
        // field is a leftover from before advanced requirements existed on
        // this tile and no longer means anything once they're set, so the
        // flat "X / Y contributed" bar below would show a number with no
        // relationship to what actually completes the tile.
        <>
          <div className="bingo-detail-section-label">Requirements</div>
          <ItemRequirementsProgress status={tile.itemRequirementsStatus} />
        </>
      ) : (
        isItemGoal &&
        tile.requiredCount > 1 && (
          <>
            <div className="bingo-detail-progress-label">
              {/* Approving a genuine extra contribution past the requirement
                  is allowed now (see api/admin/submissions.ts) specifically
                  so a real drop is never stuck permanently pending just for
                  arriving after the tile was already satisfied - so
                  approvedCount can legitimately exceed requiredCount. Capped
                  at requiredCount here with the real total called out
                  separately, rather than showing e.g. "6 / 5 contributed",
                  which reads as a bug even though it isn't one. */}
              {Math.min(tile.approvedCount, tile.requiredCount)} /{" "}
              {tile.requiredCount} contributed toward this tile
              {tile.approvedCount > tile.requiredCount &&
                ` (+${tile.approvedCount - tile.requiredCount} extra)`}
            </div>
            <div className="bingo-detail-progress-track">
              <div
                className="bingo-detail-progress-fill"
                style={{ width: `${pct}%`, background: accentColor }}
              />
            </div>
          </>
        )
      )}

      {!isItemGoal && (
        <>
          <div className="bingo-detail-progress-label">
            {(tile.teamProgress ?? 0).toLocaleString()} /{" "}
            {(tile.goalTarget ?? 0).toLocaleString()}{" "}
            {tile.goalKind === "xp" ? "combined XP" : "combined kills"} — team
            total, tracked automatically by everyone's plugin
          </div>
          <div className="bingo-detail-progress-track">
            <div
              className="bingo-detail-progress-fill"
              style={{ width: `${pct}%`, background: accentColor }}
            />
          </div>
        </>
      )}

      {isItemGoal && (
        <>
          <div className="bingo-detail-section-label">Contributors</div>
          {counted.length > 0 ? (
            <ProofList
              proofs={counted}
              itemName={hasItemList ? itemName : null}
              onOpenLightbox={onOpenLightbox}
            />
          ) : (
            <div className="admin-empty">No submissions yet.</div>
          )}

          {counted.length > 0 && (
            <>
              <div className="bingo-detail-section-label">
                Screenshots ({counted.length})
              </div>
              <ProofShots proofs={counted} onOpenLightbox={onOpenLightbox} />
            </>
          )}

          {extraDrops.length > 0 && (
            <>
              <div className="bingo-detail-section-label">
                Extra drops (team already had these)
              </div>
              <div className="bingo-detail-contributors">
                {extraDrops.map(({ key, first, count }) => (
                  <div
                    key={key}
                    className="bingo-detail-contributor bingo-detail-contributor--static"
                  >
                    <ProofAvatar proof={first} />
                    <div className="bingo-detail-contributor-info">
                      <div className="bingo-detail-contributor-name">
                        {first.submittedBy ?? "Unknown"}
                      </div>
                      <div className="bingo-detail-contributor-item">
                        {first.itemId === null
                          ? "Item not specified"
                          : itemName(first.itemId)}
                      </div>
                    </div>
                    <span className="bingo-proof-pill bingo-proof-pill--extra">
                      ×{count}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {rejected.length > 0 && (
            // Keyed so opening it on one tile doesn't open it on the next.
            <details key={tile.tileId} className="bingo-detail-rejected">
              <summary className="bingo-detail-section-label">
                Rejected ({rejected.length})
              </summary>
              <ProofList
                proofs={rejected}
                itemName={hasItemList ? itemName : null}
                onOpenLightbox={onOpenLightbox}
              />
              <ProofShots proofs={rejected} onOpenLightbox={onOpenLightbox} />
            </details>
          )}
        </>
      )}

      {!isItemGoal ? (
        <div className="bingo-detail-readonly-note">
          No proof needed — everyone on the team with the RuneLite plugin
          installed contributes to this total automatically.
        </div>
      ) : canSubmit ? (
        <div className="bingo-detail-submit">
          <div className="bingo-detail-section-label">SUBMIT PROOF</div>
          {hasItemList && (
            <ItemSelect
              options={itemOptions}
              value={selectedItemId}
              onChange={setSelectedItemId}
              placeholder={
                needsItemPick
                  ? "Which item does this show? *"
                  : "Which item is it? (optional)"
              }
              className="bingo-detail-item-select"
            />
          )}
          <label className="bingo-detail-dropzone">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="bingo-detail-dropzone-input"
              onChange={handleFileChange}
            />
            {previewUrl ? (
              <img
                src={previewUrl}
                alt=""
                className="bingo-detail-dropzone-preview"
              />
            ) : (
              <span className="bingo-detail-dropzone-empty">
                📷 Click to choose a screenshot
              </span>
            )}
          </label>
          <button
            type="button"
            className="bingo-detail-submit-btn"
            onClick={handleSubmit}
            disabled={
              !selectedFile ||
              isUploading ||
              (needsItemPick && !hasUsableItem) ||
              tile.status === "approved"
            }
          >
            {isUploading ? "Uploading…" : "SUBMIT FOR REVIEW"}
          </button>
        </div>
      ) : (
        <div className="bingo-detail-readonly-note">
          {isLoggedIn ? (
            <>
              You're viewing {viewingTeamName}'s board. Switch to your own team
              above to submit proof.
            </>
          ) : (
            <>
              You're viewing {viewingTeamName}'s board. Log in with Discord to
              submit proof.
            </>
          )}
        </div>
      )}
    </div>
  );
}
