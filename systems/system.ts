// What a ticket system is to Logbook. To add one, write a file like the
// others here and name it in index.ts: nothing else knows them by name.

/** A task, as something names it. */
export interface Task {
  /** The same wherever the task is named. */
  key: string;
  /** What people call it, e.g. `#12`; a branch has no other name. */
  id?: string;
  /** Of a branch: how it reads. */
  title?: string;
  /** Its page. */
  url?: string;
  /** Where that is, e.g. `ClickUp`. */
  at?: string;
}

/** Where a project's code is. */
export interface Place {
  /** The project's folder. */
  root: string;
  /** `host/owner/name`, by its remotes. */
  repository?: string;
}

/** A part of a commit's message: its first line, or what comes after. */
export type Part = "subject" | "body";

/** Each finds the first task it knows; what a system cannot do is left out. */
export interface System {
  /** In a commit's message, without the addresses in it. */
  inText?(text: string, part: Part, place: Place): Task | undefined;
  /** In a branch's name, where ids often stand without their `#`. */
  inBranch?(branch: string, place: Place): Task | undefined;
  /** By the address of its page. */
  byAddress?(address: URL): Task | undefined;
}

/** An id such as `ABC-123`. Several systems have them: it is the same task whichever names it. */
export const keyed = (id: string, more: Pick<Task, "url" | "at"> = {}): Task => ({ key: `key:${id}`, id, ...more });

/** A branch's name without the folders before it. */
export const lastPart = (branch: string): string => branch.slice(branch.lastIndexOf("/") + 1);
