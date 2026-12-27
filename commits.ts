// Which work led to which commits. All of a session's since its last commit
// belongs to its next one.

import type { WorkCommit } from "floon";
import { MINUTE, type Session, type Stretch } from "./work";

/** Less work than this between two commits: they were made in one go. */
const APART = 3 * MINUTE;
/** Longer than this between them, they were not. */
const TOGETHER = 60 * MINUTE;

/** Which session each commit is of. */
export function owners(sessions: Session[]): Map<string, Session> {
  const owner = new Map<string, Session>();
  const last = new Map<string, number>();
  for (const session of sessions) {
    let at = 0;
    for (const commit of session.commits) {
      while (at < session.stretches.length && session.stretches[at]!.began <= commit.at) at++;
      // Its agent made it, or else the user did after what they did last.
      const worked = commit.by_agent ? Infinity : (session.stretches[at - 1]?.ended ?? 0);
      if (worked <= (last.get(commit.id) ?? 0)) continue;
      last.set(commit.id, worked);
      owner.set(commit.id, session);
    }
  }
  return owner;
}

/** Work, with the commits it led to together; none where it is not committed yet. */
export interface Batch {
  stretches: Stretch[];
  commits: WorkCommit[];
}

/** The work of a session in the order it was done. */
export function batches({ stretches, commits }: Session): Batch[] {
  const all: Batch[] = [];
  let at = 0;
  for (const commit of commits) {
    const from = at;
    while (at < stretches.length && stretches[at]!.ended <= commit.at) at++;
    const led = stretches.slice(from, at);
    const before = all.at(-1);
    const worked = led.reduce((sum, { began, ended }) => sum + ended - began, 0);
    if (before && worked < APART && commit.at - before.commits.at(-1)!.at < TOGETHER) {
      before.stretches.push(...led);
      before.commits.push(commit);
    } else {
      all.push({ stretches: led, commits: [commit] });
    }
  }
  if (at < stretches.length) all.push({ stretches: stretches.slice(at), commits: [] });
  return all;
}

/** How much of a batch's work each of its commits has: by what it changed, but large ones not all. */
export function partsOf(commits: WorkCommit[]): number[] {
  const weights = commits.map(({ lines }) => Math.sqrt(lines + 1));
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => weight / all);
}
