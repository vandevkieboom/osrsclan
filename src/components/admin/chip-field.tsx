import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type ReactNode,
} from "react";

export interface ChipOption {
  key: string;
  label: string;
  icon: ReactNode;
}

export interface ChipGroup {
  label: string;
  options: ChipOption[];
}

export interface Chip extends ChipOption {
  /** Shown in red: something is wrong with this one. */
  isBad?: boolean;
  /** Makes the chip itself clickable. */
  onSelect?: () => void;
}

/**
 * A search box with everything picked so far inside it, used for a tile's
 * items and for what they have to come from. Changes are only saved once the
 * whole field is left: saving each pick reloads the tiles, and that reload
 * would undo a next pick made in the meantime.
 */
export function ChipField({
  label,
  placeholder,
  chips,
  groups,
  query,
  onQueryChange,
  onPick,
  onRemove,
  onPaste,
  onLeave,
}: {
  label: string;
  placeholder: string;
  chips: Chip[];
  /** What to offer for the current query, best match first. */
  groups: ChipGroup[];
  query: string;
  onQueryChange: (query: string) => void;
  onPick: (key: string) => void;
  onRemove: (key: string) => void;
  onPaste?: (e: ClipboardEvent<HTMLInputElement>) => void;
  onLeave: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(0);
  const fieldRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const shown = isOpen ? groups.filter((g) => g.options.length > 0) : [];
  const options = shown.flatMap((g) => g.options);

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function pick(key: string) {
    onPick(key);
    onQueryChange("");
    setActive(0);
    inputRef.current?.focus();
  }

  /** A click on a chip can remove what has the focus, and leaving the field
   * would then go unnoticed. */
  function keepFocus() {
    fieldRef.current?.focus();
    setIsOpen(false);
  }

  return (
    <div
      ref={fieldRef}
      tabIndex={-1}
      className="admin-chip-field"
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setIsOpen(false);
        setActive(0);
        onLeave();
      }}
    >
      <div
        className="admin-input admin-chip-field-box"
        onClick={() => inputRef.current?.focus()}
      >
        <span className="admin-chip-field-label">{label}</span>
        {chips.map((chip) => (
          <span
            key={chip.key}
            className={`admin-chip${chip.isBad ? " admin-chip--bad" : ""}`}
          >
            {chip.onSelect ? (
              <button
                type="button"
                className="admin-chip-name"
                onClick={(e) => {
                  e.stopPropagation();
                  keepFocus();
                  chip.onSelect?.();
                }}
              >
                {chip.icon}
                {chip.label}
              </button>
            ) : (
              <span className="admin-chip-name">
                {chip.icon}
                {chip.label}
              </span>
            )}
            <button
              type="button"
              className="admin-chip-remove"
              aria-label={`Remove ${chip.label}`}
              onClick={(e) => {
                e.stopPropagation();
                keepFocus();
                onRemove(chip.key);
              }}
            >
              ✕
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-label={label}
          placeholder={chips.length === 0 ? placeholder : ""}
          value={query}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onPaste={onPaste}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setActive(0);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : -1;
              setActive(
                Math.max(Math.min(active + step, options.length - 1), 0),
              );
            } else if (e.key === "Enter" && options[active]) {
              e.preventDefault();
              pick(options[active].key);
            } else if (e.key === "Escape") {
              setIsOpen(false);
            } else if (e.key === "Backspace" && !query && chips.length > 0) {
              onRemove(chips[chips.length - 1].key);
            }
          }}
        />
      </div>
      {options.length > 0 && (
        <div className="ms-panel admin-chip-field-panel">
          <div className="ms-list" role="listbox" ref={listRef}>
            {shown.map((group, i) => (
              <div key={group.label}>
                <div
                  className={`ms-group-label${i === 0 ? " ms-group-label--first" : ""}`}
                >
                  {group.label}
                </div>
                {group.options.map((option) => {
                  const isActive = options[active] === option;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={isActive}
                      className={`ms-item${isActive ? " selected" : ""}`}
                      // Keeps the cursor in the box, so the list stays open.
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pick(option.key)}
                    >
                      {option.icon}
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
