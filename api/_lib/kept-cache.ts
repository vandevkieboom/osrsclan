// Answers that are slow to get and must survive a deploy. Vercel's CDN forgets
// everything on every deploy, which made the first visit to the stats tab take
// minutes; its Runtime Cache doesn't.
import { getCache } from "@vercel/functions";

export interface Kept<T> {
  value: T;
  /** When it was looked up. */
  at: number;
}

const KEEP_SECONDS = 30 * 24 * 60 * 60;

// The default squeezes every key into 32 bits, where two can end up the same.
const cache = () =>
  getCache({ namespace: "stats", keyHashFunction: (key) => key });

/** Null when it isn't there, or the cache is down: then it's looked up. */
export async function readKept<T>(key: string): Promise<Kept<T> | null> {
  try {
    return ((await cache().get(key)) as Kept<T> | null | undefined) ?? null;
  } catch (err) {
    console.error("Failed to read the runtime cache:", err);
    return null;
  }
}

export async function keep<T>(key: string, value: T): Promise<void> {
  try {
    const kept: Kept<T> = { value, at: Date.now() };
    await cache().set(key, kept, { ttl: KEEP_SECONDS });
  } catch (err) {
    console.error("Failed to write the runtime cache:", err);
  }
}
