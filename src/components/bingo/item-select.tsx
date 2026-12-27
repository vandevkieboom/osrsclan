import type { ItemOption } from "./item-options";

/** Dropdown of a tile's items; the ones the team has enough of are greyed out. */
export function ItemSelect({
  options,
  value,
  onChange,
  placeholder,
  className,
}: {
  options: ItemOption[];
  value: number | null;
  onChange: (itemId: number | null) => void;
  placeholder: string;
  className: string;
}) {
  return (
    <select
      className={className}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      aria-label="Which item does this screenshot show?"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.itemId} value={o.itemId} disabled={o.full}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
