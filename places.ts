// Where the code of each project is, by its git remotes.

import { floon } from "floon";
import type { Place } from "./systems";
import { MINUTE } from "./work";

/** How often it looks again. */
const AGAIN = 10 * MINUTE;

const places = new Map<string, Place>();
/** When it looked last in a root, and its first look. */
const looks = new Map<string, { at: number; first: Promise<void> }>();

export const placeOf = (root: string): Place => places.get(root) ?? { root };

/** Finds out where the code of the projects in `roots` is. What it finds later,
 * as a remote may be added, is told by `changed`: nobody waits for that. */
export async function locate(roots: string[], changed: () => void): Promise<void> {
  await Promise.all(
    roots.map((root) => {
      const before = looks.get(root);
      if (before && Date.now() - before.at < AGAIN) return before.first;
      const look = lookAt(root, changed);
      const first = before?.first ?? look;
      looks.set(root, { at: Date.now(), first });
      return first;
    }),
  );
}

async function lookAt(root: string, changed: () => void): Promise<void> {
  try {
    const { remotes } = await floon.call("git.describe", { repository: root });
    const repository = remotes.map(({ address }) => repositoryAt(address)).find(Boolean);
    if (repository === placeOf(root).repository) return;
    places.set(root, { root, repository });
    changed();
  } catch {
    // No repository there, or not now: what was found before stays.
  }
}

/** `host/owner/name` of a remote, whether by https or ssh. */
export function repositoryAt(address: string): string | undefined {
  const [, host, path] = /^(?:\w+:\/\/)?(?:[^@/]+@)?([\w.-]+)(?::\d+(?=\/))?[:/]+(.+?)(?:\.git)?\/?$/.exec(address) ?? [];
  return host?.includes(".") && path ? `${host}/${path}` : undefined;
}
