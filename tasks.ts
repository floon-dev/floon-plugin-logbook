// Which task a piece of work is for. `SOURCES` is the only place that decides
// it: where to look, in order. How ids look is up to the systems.
//
// To let users say it themselves one day, add a source at the top that looks
// up `Work.key`: it stays the same whenever the work is read again.

import type { Finder, Place, Task } from "./systems";

/** Work to find the task of: what led to a commit, or what is not committed yet. */
export interface Work {
  /** Names it for good: its session with its commit, or with when it began. */
  key: string;
  place: Place;
  /** The commit's message. */
  message?: string;
  branch?: string;
  /** The addresses in the prompts that led to it. */
  addresses: string[];
  /** The task its branch is for, by all that was committed on it. */
  ofBranch?: Task;
}

type Source = (work: Work, finder: Finder) => Task | undefined;

const SOURCES: Source[] = [
  ({ message, place }, finder) => (message ? finder.inMessage(message, place) : undefined),
  ({ branch, place }, finder) => (branch ? finder.inBranch(branch, place) : undefined),
  // Prompts that lead to several say nothing.
  ({ addresses }, finder) => {
    const [only, ...more] = finder.byAddresses(addresses);
    return more.length ? undefined : only;
  },
  ({ ofBranch }) => ofBranch,
];

export function taskOf(work: Work, finder: Finder): Task | undefined {
  for (const source of SOURCES) {
    const task = source(work, finder);
    if (task) return task;
  }
  return undefined;
}

const SHARED =
  /^(?:main|master|trunk|dev|devel|develop|development|staging|stage|testing|test|qa|prod|production|live|next|release|gh-pages)(?:$|[/-]v?\d)|^releases?\//i;

/** Whether all work ends up on `branch`, whatever task it is for. */
export const isShared = (branch: string): boolean => SHARED.test(branch);

/** A branch made for one thing, as the task it is. */
export const asTask = (branch: string, { root, repository }: Place): Task => ({
  key: `branch:${repository ?? root} ${branch}`,
  title: titleOf(branch),
});

/** `feature/discount-codes` as one reads it. */
export function titleOf(branch: string): string {
  const words = branch.slice(branch.lastIndexOf("/") + 1).replace(/[_-]+/g, " ").trim() || branch;
  return words[0]!.toUpperCase() + words.slice(1);
}

/** What a commit says it did, without the id and signs around it. */
export function subjectOf(message: string, id?: string): string {
  const [subject = ""] = message.split("\n", 1);
  let text = subject;
  if (id) {
    const plain = RegExp.escape(id.replace(/^#/, ""));
    text = text.replace(new RegExp(`[([]?(?:#|CU-)?${plain}(?!\\w)[)\\]]?`, "i"), " ");
  }
  text = text.replace(/\s+/g, " ").replace(/^[\s:–|-]+|[\s:–|-]+$/g, "");
  return text || subject;
}
