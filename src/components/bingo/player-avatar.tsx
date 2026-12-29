import { useState } from "react";
import { initialsOf } from "./bingo-helpers";

export function PlayerAvatar({
  name,
  avatarUrl,
}: {
  name: string | null;
  avatarUrl: string | null;
}) {
  // Discord drops the old picture when somebody changes theirs, and the site
  // only learns the new one at their next login. Until then: their initial.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  return avatarUrl && avatarUrl !== brokenUrl ? (
    <img
      src={avatarUrl}
      alt=""
      className="bingo-detail-contributor-avatar"
      onError={() => setBrokenUrl(avatarUrl)}
    />
  ) : (
    <span className="bingo-detail-contributor-avatar">
      {initialsOf(name ?? "?")}
    </span>
  );
}
