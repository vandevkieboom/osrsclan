interface ProfileListRow {
  key: string;
  name: string;
  icon: string;
  value: number;
}

/** A long list scrolls inside its own panel. */
export function ProfileList({
  title,
  rows,
  emptyText,
}: {
  title: string;
  rows: ProfileListRow[];
  emptyText?: string;
}) {
  return (
    <section className="profile-panel">
      <h2>{title}</h2>
      {rows.length === 0 && emptyText && (
        <div className="profile-empty">{emptyText}</div>
      )}
      <div className="profile-rows">
        {rows.map((row) => (
          <div key={row.key} className="profile-row">
            <img src={row.icon} alt="" />
            <span className="profile-row-name">{row.name}</span>
            <b>{row.value.toLocaleString("en-US")}</b>
          </div>
        ))}
      </div>
    </section>
  );
}
