// Where the code of each project is, by its git remotes.

import { floon } from "floon";
import type { Place } from "./systems";

const places = new Map<string, Place>();

export const placeOf = (root: string): Place => places.get(root) ?? { root };

/** Finds out where the code of the project in `root` is, once. */
export async function locate(root: string): Promise<void> {
  if (places.has(root)) return;
  places.set(root, { root });
  try {
    const { remotes } = await floon.call("git.describe", { repository: root });
    const repository = remotes.map(({ address }) => repositoryAt(address)).find(Boolean);
    places.set(root, { root, repository });
  } catch {
    // No repository there.
  }
}

/** `host/owner/name` of a remote, whether by https or ssh. */
export function repositoryAt(address: string): string | undefined {
  const [, host, path] = /^(?:\w+:\/\/)?(?:[^@/]+@)?([\w.-]+)(?::\d+(?=\/))?[:/]+(.+?)(?:\.git)?\/?$/.exec(address) ?? [];
  return host?.includes(".") && path ? `${host}/${path}` : undefined;
}
