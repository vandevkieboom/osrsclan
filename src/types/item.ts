export type CheckResult = "pass" | "pass-alt" | "partial" | "fail";

export type ApiCheck =
  | { type: "combat-achievement"; tier: string }
  | { type: "quest-cape" }
  | {
      type: "quest";
      name: string;
      /** Display only: the item this quest unlocks, when that item is what
       * the requirement is really about ("What counts?" panel). */
      item?: string;
    }
  | { type: "diary-cape" }
  | { type: "total-level"; required: number }
  | { type: "skill-level"; skill: string; required: number }
  | { type: "collection-item"; names: string[] }
  | { type: "collection-count"; names: string[]; required: number }
  | {
      type: "collection-quantity";
      name: string;
      required: number;
      displayTotal?: number;
    }
  | { type: "collection-any-group"; groups: string[][]; required: number }
  | { type: "collection-full-groups"; groups: string[][]; required: number }
  | { type: "collection-all-plus-any"; all: string[]; any: string[] }
  | {
      type: "collection-any-of";
      primary: ApiCheck;
      alternatives: ApiCheck[];
      /** An alternative is an equally valid way to meet the requirement, so it
       * passes outright (green) instead of as "pass-alt". */
      alternativesCountAsPass?: boolean;
      /** Display only: the gear slot this check covers ("Helm") when it is
       * one slot of a collection-all-checks set, for the "What counts?" panel. */
      label?: string;
    }
  | {
      type: "combat-achievement-task";
      names: string[];
      /** Display only: the item these tasks stand for ("What counts?"
       * panel), when the item itself can't be tracked. */
      item?: string;
    }
  /** Can't be tracked at all (not in the collection log): never passes on its
   * own; the tile completes when an admin manually verifies it. */
  | { type: "manual"; name: string }
  | {
      type: "collection-piece-types";
      pieceGroups: string[][];
      required: number;
    }
  | { type: "collection-all-checks"; checks: ApiCheck[] }
  | { type: "collection-masori-f" };

export type Item = {
  name: string;
  img: string;
  alt: string;
  apiCheck?: ApiCheck;
};
