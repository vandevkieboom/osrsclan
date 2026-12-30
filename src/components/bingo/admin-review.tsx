import { useState } from "react";
import type { AdminSubmission, ReviewDecision } from "../../services/admin";
import { itemIconUrl } from "../../services/board";
import { useItemNames } from "../../hooks/useItemNames";
import { buildItemOptions, onlyItemId } from "./item-options";
import { ItemRequirementsProgress } from "./item-requirements-progress";
import { ItemSelect } from "./item-select";

type ReviewHandler = (
  id: number,
  decision: ReviewDecision,
  itemId?: number,
) => Promise<void>;

interface AdminReviewProps {
  submissions: AdminSubmission[] | null;
  /** Approved uploads on a unique-items tile that nobody named the item of. */
  approvedWithoutItem: AdminSubmission[];
  /** The last approvals, newest first. */
  recentlyApproved: AdminSubmission[];
  /** "grouped" (default) clusters by tile+team for spotting duplicates;
   * "oldest" is meant to show a flat, strictly-chronological queue for
   * clearing a launch-day backlog fastest - see groupSubmissions below for
   * why this has to change what's actually rendered, not just what's
   * requested from the server. */
  sort: "grouped" | "oldest";
  onReview: ReviewHandler;
  onOpenLightbox: (url: string) => void;
}

interface Group {
  key: string;
  /** Everything about the tile and team, which all submissions here share. */
  first: AdminSubmission;
  submissions: AdminSubmission[];
}

// Submissions arrive already sorted by tile then team (see
// api/admin/submissions.ts), so a single pass keeps that order — no separate
// sort needed here.
function groupByTileAndTeam(submissions: AdminSubmission[]): Group[] {
  const groups = new Map<string, Group>();
  for (const sub of submissions) {
    const key = `${sub.tileId}:${sub.teamId}`;
    const group = groups.get(key);
    if (group) group.submissions.push(sub);
    else groups.set(key, { key, first: sub, submissions: [sub] });
  }
  return [...groups.values()];
}

// One submission per "group", in the exact order the server sent them
// (oldest first, ignoring tile/team - see api/admin/submissions.ts). This
// used to just be groupByTileAndTeam(submissions) regardless of sort mode,
// which silently re-clustered everything back into tile+team order right
// after the server had gone to the trouble of sending it chronologically -
// the "Oldest first" toggle changed the request and then had its effect
// immediately undone by this component's own rendering.
function groupOldestFirst(submissions: AdminSubmission[]): Group[] {
  return submissions.map((sub) => ({
    key: String(sub.id),
    first: sub,
    submissions: [sub],
  }));
}

const isUniqueItemTile = (sub: AdminSubmission) =>
  sub.requireUniqueItems &&
  !sub.itemRequirementsStatus &&
  sub.tileItemIds.length > 0;

const itemOptionsOf = (
  sub: AdminSubmission,
  itemName: (itemId: number) => string,
) =>
  buildItemOptions(
    {
      itemRequirementsStatus: sub.itemRequirementsStatus,
      itemIds: sub.tileItemIds,
      usedUpItemIds: isUniqueItemTile(sub) ? sub.alreadyApprovedItemIds : [],
    },
    itemName,
  );

function SubmissionRow({
  sub,
  itemName,
  onReview,
  onOpenLightbox,
}: {
  sub: AdminSubmission;
  itemName: (itemId: number) => string;
  onReview: ReviewHandler;
  onOpenLightbox: (url: string) => void;
}) {
  // Starts at what the plugin found or the player picked; the reviewer can
  // correct it, since they are the one actually looking at the screenshot.
  // Undefined until they do.
  const [pickedItemId, setPickedItemId] = useState<number | null | undefined>();
  // A second click while the first is still on its way would be answered with
  // "someone else already reviewed this".
  const [isSaving, setIsSaving] = useState(false);
  async function review(decision: ReviewDecision, pickedItemId?: number) {
    setIsSaving(true);
    try {
      await onReview(sub.id, decision, pickedItemId);
    } finally {
      setIsSaving(false);
    }
  }

  // On a plain tile the item doesn't decide whether it counts, but the stats
  // need it.
  const needsItem =
    isUniqueItemTile(sub) || sub.itemRequirementsStatus !== null;
  const options = itemOptionsOf(sub, itemName);
  const itemId =
    pickedItemId === undefined
      ? (sub.itemId ?? onlyItemId(options))
      : pickedItemId;
  const picked = options.find((o) => o.itemId === itemId);
  const isFixingApproval = sub.status === "approved";

  const isItemMissing = needsItem
    ? !picked
    : options.length > 0 && itemId === null;
  const blockedReason = isItemMissing
    ? "Pick which item this screenshot shows first"
    : needsItem && picked?.full
      ? "This team already has this item"
      : null;

  // Narrowed to a local so the `onClick` closure below still knows it's a
  // string — TS drops property-access narrowing across a function boundary.
  const proofUrl = sub.proofUrl;

  return (
    <div className="bingo-admin-row">
      {itemId ? (
        <img src={itemIconUrl(itemId)} alt="" className="bingo-admin-icon" />
      ) : (
        <span className="bingo-admin-icon bingo-admin-icon--placeholder" aria-hidden="true" />
      )}
      <div className="bingo-admin-info">
        <div className="bingo-admin-meta">submitted by {sub.submittedBy}</div>
        {!!itemId && (
          <div className="bingo-admin-meta bingo-admin-meta--item">
            {picked?.name ?? itemName(itemId)}
          </div>
        )}
        <div className="bingo-admin-meta bingo-admin-meta--timestamp">
          {sub.uploadedByHand ? "Manual upload" : "Sent by plugin"} ·{" "}
          {new Date(sub.createdAt).toLocaleString()}
        </div>
        {picked?.full && (
          <div className="bingo-admin-meta bingo-admin-meta--warning">
            Duplicate: this team already has this item
          </div>
        )}
      </div>
      {options.length > 0 && (
        <ItemSelect
          options={options}
          value={itemId}
          onChange={setPickedItemId}
          placeholder="Which item?"
          className="admin-select bingo-admin-item-select"
        />
      )}
      {proofUrl && (
        // A button that opens the same click-to-zoom Lightbox the player
        // board's screenshot grid uses, not a raw new-tab link — a plain
        // <a href> handed the browser the file at whatever resolution it was
        // captured at (a full desktop capture can be 2500px+), with no way to
        // cap or dismiss it short of closing the tab.
        <button
          type="button"
          className="bingo-admin-proof-link"
          onClick={() => onOpenLightbox(proofUrl)}
        >
          View proof
        </button>
      )}
      <button
        type="button"
        className="bingo-admin-approve"
        disabled={isSaving || blockedReason !== null}
        data-tooltip={blockedReason ?? undefined}
        onClick={() =>
          review(
            isFixingApproval ? "set-item" : "approved",
            itemId ?? undefined,
          )
        }
      >
        {isFixingApproval ? "SAVE ITEM" : "APPROVE"}
      </button>
      <button
        type="button"
        className="bingo-admin-reject"
        disabled={isSaving}
        onClick={() => {
          if (!isFixingApproval) {
            review("rejected");
          } else if (
            window.confirm(
              `Undo this approval? ${sub.teamName} loses this one on ${sub.tileName}.`,
            )
          ) {
            review("undo-approval");
          }
        }}
      >
        REJECT
      </button>
    </div>
  );
}

function SubmissionGroup({
  group,
  itemName,
  onReview,
  onOpenLightbox,
}: {
  group: Group;
  itemName: (itemId: number) => string;
  onReview: ReviewHandler;
  onOpenLightbox: (url: string) => void;
}) {
  const { first } = group;
  return (
    <div className="bingo-admin-group">
      <div className="bingo-admin-group-header">
        {first.iconUrl ? (
          <img src={first.iconUrl} alt="" className="bingo-admin-icon" />
        ) : (
          <span className="bingo-admin-icon bingo-admin-icon--placeholder" aria-hidden="true" />
        )}
        <div className="bingo-admin-tile-name">
          {first.tileName} — {first.teamName}
        </div>
        {first.requireUniqueItems && !first.itemRequirementsStatus && (
          <span className="bingo-admin-unique-badge">Unique items required</span>
        )}
      </div>
      {first.itemRequirementsStatus ? (
        <ItemRequirementsProgress status={first.itemRequirementsStatus} />
      ) : (
        first.requireUniqueItems &&
        first.alreadyApprovedItemIds.length > 0 && (
          <div className="bingo-admin-group-context">
            Already approved for this team:{" "}
            {first.alreadyApprovedItemIds.map(itemName).join(", ")}
          </div>
        )
      )}
      {group.submissions.map((sub) => (
        <SubmissionRow
          key={sub.id}
          sub={sub}
          itemName={itemName}
          onReview={onReview}
          onOpenLightbox={onOpenLightbox}
        />
      ))}
    </div>
  );
}

function ApprovedRow({
  sub,
  itemName,
  onReview,
  onOpenLightbox,
}: {
  sub: AdminSubmission;
  itemName: (itemId: number) => string;
  onReview: ReviewHandler;
  onOpenLightbox: (url: string) => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [pickedItemId, setPickedItemId] = useState<number | null>(null);
  const { proofUrl, reviewedAt, reviewedBy } = sub;
  // Nobody said what it was, so that can still be filled in.
  const options =
    sub.itemId === null && sub.tileItemIds.length > 1
      ? itemOptionsOf(sub, itemName)
      : [];
  const iconUrl = sub.itemId !== null ? itemIconUrl(sub.itemId) : sub.iconUrl;

  async function undo() {
    if (
      !window.confirm(
        `Undo this approval? It stops counting for ${sub.teamName} on ${sub.tileName} and goes back to the review list.`,
      )
    ) {
      return;
    }
    await save("reopen");
  }

  async function save(decision: ReviewDecision, itemId?: number) {
    setIsSaving(true);
    try {
      await onReview(sub.id, decision, itemId);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="bingo-admin-row">
      {iconUrl ? (
        <img src={iconUrl} alt="" className="bingo-admin-icon" />
      ) : (
        <span className="bingo-admin-icon bingo-admin-icon--placeholder" aria-hidden="true" />
      )}
      <div className="bingo-admin-info">
        <div className="bingo-admin-tile-name">
          {sub.tileName} — {sub.teamName}
        </div>
        <div className="bingo-admin-meta">submitted by {sub.submittedBy}</div>
        {sub.itemId !== null && (
          <div className="bingo-admin-meta bingo-admin-meta--item">
            {itemName(sub.itemId)}
          </div>
        )}
        {reviewedAt && (
          <div className="bingo-admin-meta bingo-admin-meta--timestamp">
            Approved{reviewedBy && ` by ${reviewedBy}`} ·{" "}
            {new Date(reviewedAt).toLocaleString()}
          </div>
        )}
      </div>
      {options.length > 0 && (
        <ItemSelect
          options={options}
          value={pickedItemId}
          onChange={setPickedItemId}
          placeholder="Which item?"
          className="admin-select bingo-admin-item-select"
        />
      )}
      {proofUrl && (
        <button
          type="button"
          className="bingo-admin-proof-link"
          onClick={() => onOpenLightbox(proofUrl)}
        >
          View proof
        </button>
      )}
      {options.length > 0 && (
        <button
          type="button"
          className="bingo-admin-approve"
          disabled={isSaving || !pickedItemId}
          onClick={() => pickedItemId && save("set-item", pickedItemId)}
        >
          SAVE ITEM
        </button>
      )}
      <button
        type="button"
        className="bingo-admin-reject"
        disabled={isSaving}
        onClick={undo}
      >
        UNDO
      </button>
    </div>
  );
}

export function AdminReview({
  submissions,
  approvedWithoutItem,
  recentlyApproved,
  sort,
  onReview,
  onOpenLightbox,
}: AdminReviewProps) {
  const pending = submissions ?? [];
  const itemName = useItemNames(
    pending.length > 0 ||
      approvedWithoutItem.length > 0 ||
      recentlyApproved.length > 0,
  );

  const renderGroup = (group: Group) => (
    <SubmissionGroup
      key={group.key}
      group={group}
      itemName={itemName}
      onReview={onReview}
      onOpenLightbox={onOpenLightbox}
    />
  );

  return (
    <>
      {pending.length === 0 ? (
        <div className="bingo-admin-empty">No pending submissions.</div>
      ) : (
        <div className="bingo-admin-list">
          {(sort === "oldest"
            ? groupOldestFirst(pending)
            : groupByTileAndTeam(pending)
          ).map(renderGroup)}
        </div>
      )}
      {approvedWithoutItem.length > 0 && (
        <section className="bingo-admin-missing-items">
          <h3 className="bingo-admin-missing-items-title">
            Approved without an item ({approvedWithoutItem.length})
          </h3>
          <p className="bingo-admin-missing-items-hint">
            These count for the team, but nobody filled in which item they are,
            so the site can't spot a second one. Open the proof and pick the
            item. If it's greyed out, the team already has it: reject this one.
          </p>
          <div className="bingo-admin-list">
            {groupByTileAndTeam(approvedWithoutItem).map(renderGroup)}
          </div>
        </section>
      )}
      {recentlyApproved.length > 0 && (
        <details className="bingo-admin-recent">
          <summary>Recently approved</summary>
          <p className="bingo-admin-missing-items-hint">
            Approved one by mistake? Undo puts it back in the review list, where
            you can reject it or change the item. These are the last 20: use the
            team and tile filters above to find an older one.
          </p>
          <div className="bingo-admin-list bingo-admin-list--compact">
            {recentlyApproved.map((sub) => (
              <ApprovedRow
                key={sub.id}
                sub={sub}
                itemName={itemName}
                onReview={onReview}
                onOpenLightbox={onOpenLightbox}
              />
            ))}
          </div>
        </details>
      )}
    </>
  );
}
