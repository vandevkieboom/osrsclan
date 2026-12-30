import { SearchIcon } from "./search-icon";

export function PlayerSearchInput({
  value,
  onChange,
  placeholder = "Search by name",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="player-search-wrap">
      <SearchIcon />
      <input
        type="text"
        className="player-search-input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
