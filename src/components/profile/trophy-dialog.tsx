import { useEffect, useRef, useState } from "react";
import type { Trophy } from "../../services/profile";

/** Everything a player won; admins can add and remove trophies here. */
export function TrophyDialog({
  trophies,
  isAdmin,
  onAdd,
  onRemove,
  onClose,
}: {
  trophies: Trophy[];
  isAdmin: boolean;
  onAdd: (label: string, date: string) => Promise<void>;
  onRemove: (id: number) => Promise<void>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newDate, setNewDate] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.showModal();
    // Otherwise the browser puts its focus border on the first button.
    dialog?.focus();
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  async function handleAdd() {
    if (!newLabel.trim()) return;
    await onAdd(newLabel.trim(), newDate.trim());
    setNewLabel("");
    setNewDate("");
  }

  return (
    <dialog
      ref={dialogRef}
      className="trophy-dialog"
      tabIndex={-1}
      aria-labelledby="trophy-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Only the darkened page around it is the dialog element itself.
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="trophy-dialog-content">
        {/* Same title and buttons as the "What counts?" panel. */}
        <div className="trophy-dialog-head">
          <h2 id="trophy-dialog-title" className="wc-title">
            Trophy Case
          </h2>
          {isAdmin && (
            <button
              type="button"
              className="wc-close"
              aria-label={isEditing ? "Done" : "Edit trophies"}
              onClick={() => setIsEditing(!isEditing)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d={
                    isEditing
                      ? "M5 12.5l4.5 4.5L19 7.5"
                      : "M4 20l1-4.5L16.5 4 20 7.5 8.5 19 4 20zM14 6.5l3.5 3.5"
                  }
                />
              </svg>
            </button>
          )}
          <button
            type="button"
            className="wc-close"
            aria-label="Close"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="trophy-dialog-list">
          {trophies.length === 0 && (
            <div className="profile-empty">No trophies yet.</div>
          )}
          {trophies.map((trophy) => (
            <div key={trophy.id} className="profile-row">
              <img src="/trophy.png" alt="" />
              <span className="profile-row-name">{trophy.label}</span>
              <span className="profile-row-date">{trophy.date}</span>
              {isEditing && (
                <button
                  type="button"
                  className="admin-btn-remove"
                  aria-label={`Remove ${trophy.label}`}
                  onClick={() => onRemove(trophy.id)}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>

        {isEditing && (
          <div className="profile-trophy-form">
            <input
              className="admin-input"
              placeholder="e.g. Skill of the Week: Fishing — Winner"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
            />
            <input
              className="admin-input"
              placeholder="Aug 2026"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />
            <button
              type="button"
              className="admin-btn-primary"
              onClick={handleAdd}
            >
              Add
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
