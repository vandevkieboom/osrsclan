// Straight from the visitor's browser to RuneProfile, which allows that: the
// files don't need our API key, and this way they don't cost us anything.
const RUNEPROFILE_API = "https://api.runeprofile.com/v1";

// The figure RuneProfile itself shows for players who never saved theirs.
const STANDARD_CHARACTER =
  "https://cdn.jsdelivr.net/gh/ReinhardtR/runeprofile@42cb33b284197c9ed80e72af670eb0550692d2ba/apps/web/src/core/assets/default-player-model.glb";

export async function fetchCharacter(
  rsn: string,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  const own = await fetch(
    `${RUNEPROFILE_API}/accounts/${encodeURIComponent(rsn)}/model`,
    { signal },
  );
  if (own.ok) return own.arrayBuffer();
  const standard = await fetch(STANDARD_CHARACTER, { signal });
  if (!standard.ok) throw new Error(`Request failed (${standard.status})`);
  return standard.arrayBuffer();
}
