import { Fragment, useState, type ReactNode } from "react";

/** The box on the left: a bar per group, of which one is open. */
export function FoldMenu({
  groups,
  initialGroup,
}: {
  groups: Array<{ name: string; items: ReactNode }>;
  initialGroup: string;
}) {
  const [openGroup, setOpenGroup] = useState(initialGroup);

  return (
    <nav className="hs-menu">
      {groups.map(({ name, items }) => {
        const isOpen = name === openGroup;
        return (
          <Fragment key={name}>
            <button
              type="button"
              className={`hs-bar${isOpen ? " hs-bar--open" : ""}`}
              aria-expanded={isOpen}
              onClick={() => setOpenGroup(name)}
            >
              {name}
              <span
                className={`arrow${isOpen ? " arrow--open" : ""}`}
                aria-hidden="true"
              />
            </button>
            {isOpen && <div className="hs-menu-items">{items}</div>}
          </Fragment>
        );
      })}
    </nav>
  );
}
