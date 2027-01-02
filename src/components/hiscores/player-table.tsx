import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { getRankForRole } from "../../services/profile";
import { getTrophyIcon, getTypeIcon } from "./hiscores-helpers";

export interface TableColumn {
  name: string;
  width: string;
  /** "main" decides the ranking, "extra" is left out on a phone. */
  kind: "main" | "extra";
  color?: "gain" | "dim";
}

export interface TableRow {
  username: string;
  displayName: string;
  type: string;
  place: number;
  /** One for each column. */
  values: string[];
}

// Same as .hs-rows .hs-row in hiscores.css.
const ROW_HEIGHT = 40;
const ROWS_PER_STEP = 10;

const PLACE_CLASSES = [
  "top1-player-name",
  "top2-player-name",
  "top3-player-name-bronze",
];

function PlayerRow({
  row,
  columns,
  role,
  className = "",
  onClick,
}: {
  row: TableRow;
  columns: TableColumn[];
  role: string | undefined;
  className?: string;
  onClick?: () => void;
}) {
  const trophyIcon = getTrophyIcon(row.place);
  const typeIcon = getTypeIcon(row.type);
  const rank = getRankForRole(role);
  const place = trophyIcon ? (
    <img src={trophyIcon} alt={`Place ${row.place}`} />
  ) : (
    row.place
  );

  return (
    <div role="row" className={`hs-row ${className}`} onClick={onClick}>
      <span role="cell" className="hs-place">
        {onClick ? (
          <button type="button" aria-label="Show my place in the list">
            {place}
          </button>
        ) : (
          place
        )}
      </span>
      <span role="cell" className="hs-player">
        {typeIcon && <img src={typeIcon} alt="" />}
        {rank && <img src={rank.icon} alt="" referrerPolicy="no-referrer" />}
        <Link
          to={`/profile?rsn=${encodeURIComponent(row.displayName)}`}
          className={PLACE_CLASSES[row.place - 1]}
          onClick={(e) => e.stopPropagation()}
        >
          {row.displayName}
        </Link>
      </span>
      {columns.map((column, i) => (
        <span
          key={column.name}
          role="cell"
          className={`hs-value hs-value--${column.kind} ${
            column.color && row.values[i] !== "—"
              ? `hs-value--${column.color}`
              : ""
          }`}
        >
          {row.values[i]}
        </span>
      ))}
    </div>
  );
}

/**
 * Everyone in one scrolling list, with your own row always in view. Only the
 * rows around the visible part are drawn, drawing all of them is slow.
 */
export function PlayerTable({
  columns,
  rows,
  search,
  rowFilter,
  roles,
  ownName,
  onClearFilters,
  message,
  isBusy = false,
}: {
  columns: TableColumn[];
  rows: TableRow[];
  search: string;
  rowFilter?: (row: TableRow) => boolean;
  roles: Map<string, string> | null;
  ownName: string | null | undefined;
  onClearFilters: () => void;
  /** Shown instead of the rows, for example while loading. */
  message?: string;
  isBusy?: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const isJumpWaiting = useRef(false);
  const ownKey = ownName?.trim().toLowerCase();
  const isOwn = (row: TableRow) =>
    row.username.toLowerCase() === ownKey ||
    row.displayName.toLowerCase() === ownKey;
  const ownRow = ownKey && !message ? rows.find(isOwn) : undefined;
  const query = search.trim().toLowerCase();
  const visibleRows = rows.filter(
    (row) =>
      (row.displayName.toLowerCase().includes(query) ||
        row.username.toLowerCase().includes(query)) &&
      (!rowFilter || rowFilter(row)),
  );
  const lastStep = Math.floor(visibleRows.length / ROWS_PER_STEP);
  const firstRow = Math.max(0, Math.min(step, lastStep) - 1) * ROWS_PER_STEP;
  const drawnRows = visibleRows.slice(firstRow, firstRow + 5 * ROWS_PER_STEP);

  function scrollToOwnRow() {
    const list = listRef.current;
    if (!list || !ownRow) return;
    list.scrollTo({
      top:
        rows.indexOf(ownRow) * ROW_HEIGHT -
        (list.clientHeight - ROW_HEIGHT) / 2,
      behavior: "smooth",
    });
  }

  const isEveryoneShown = visibleRows.length === rows.length;

  function showOwnRow() {
    if (isEveryoneShown) return scrollToOwnRow();
    isJumpWaiting.current = true;
    onClearFilters();
  }

  // The list has to be complete before it can scroll to your row.
  useEffect(() => {
    if (!isJumpWaiting.current || !isEveryoneShown) return;
    isJumpWaiting.current = false;
    scrollToOwnRow();
  });

  return (
    <div
      role="table"
      className={`hs-table${isBusy ? " hs-table--busy" : ""}`}
      style={
        {
          "--columns": columns.map((column) => column.width).join(" "),
        } as CSSProperties
      }
    >
      <div role="row" className="hs-row hs-head">
        <span role="columnheader">Rank</span>
        <span role="columnheader">Player</span>
        {columns.map((column) => (
          <span
            key={column.name}
            role="columnheader"
            className={`hs-value--${column.kind}`}
          >
            {column.name}
          </span>
        ))}
      </div>
      <div
        ref={listRef}
        role="rowgroup"
        className="hs-rows"
        onScroll={(e) =>
          setStep(
            Math.floor(
              e.currentTarget.scrollTop / (ROW_HEIGHT * ROWS_PER_STEP),
            ),
          )
        }
      >
        {message || visibleRows.length === 0 ? (
          <div className="hs-message">{message ?? "No matches."}</div>
        ) : (
          <div
            style={{
              boxSizing: "border-box",
              height: visibleRows.length * ROW_HEIGHT,
              paddingTop: firstRow * ROW_HEIGHT,
            }}
          >
            {drawnRows.map((row) => (
              <PlayerRow
                key={row.username}
                row={row}
                columns={columns}
                role={roles?.get(row.username.toLowerCase())}
                className={row === ownRow ? "hs-row--own" : ""}
              />
            ))}
          </div>
        )}
      </div>
      {ownRow && (
        <PlayerRow
          row={ownRow}
          columns={columns}
          role={roles?.get(ownRow.username.toLowerCase())}
          className="hs-row--pinned"
          onClick={showOwnRow}
        />
      )}
    </div>
  );
}
