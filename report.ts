// What was done, by task and day: the work of all sessions, with the task each
// part is for. Where to look for that is in tasks.ts.

import type { AgentKind, WorkCommit, WorkTokens } from "floon";
import { Branches, branchOf } from "./branches";
import { batches, owners, partsOf } from "./commits";
import { ownTimes } from "./own-time";
import type { Finder, Place, Task } from "./systems";
import { subjectOf, taskOf, titleOf } from "./tasks";
import { type Entry, type Session, type Stretch, dayOf, nextDay, sum } from "./work";

export interface KnownTask extends Task {
  title: string;
}

/** A commit with the work that led to it, or its part of that. */
export interface Commit {
  commit: WorkCommit;
  session: Session;
  task?: string;
  agents: number;
  own: number;
  cost: number;
  tokens: number;
  unpriced: number;
}

export interface Report {
  entries: Entry[];
  tasks: Map<string, KnownTask>;
  /** In the order they were made. */
  commits: Commit[];
  /** The key of the task a branch is for, if it is for one. */
  taskOf(root: string, branch: string): string | undefined;
}

export interface Options {
  /** The user's longest pause that is still work, in milliseconds. */
  pause: number;
  finder: Finder;
  placeOf(root: string): Place;
  /** What tokens cost, in dollars; undefined where nobody knows. */
  priceOf(agent: AgentKind, tokens: WorkTokens): number | undefined;
}

export function report(sessions: Session[], options: Options): Report {
  const { finder, placeOf } = options;
  const owner = owners(sessions);
  const parts = sessions.flatMap((session) => {
    const commits = session.commits.filter(({ id }) => owner.get(id) === session);
    return batches({ ...session, commits }).map((batch) => ({ ...batch, session, branch: branchOf(batch.stretches) }));
  });
  const branches = new Branches(finder, placeOf);
  for (const { session, commits, branch } of parts) {
    if (branch) branches.note(session.root, branch, commits.map(({ message }) => message));
  }

  const tasks = new Tasks(branches);
  const times = ownTimes(sessions, options.pause);
  const entries: Entry[] = [];
  const made: Commit[] = [];
  for (const { session, stretches, commits, branch } of parts) {
    const { root, key } = session;
    const addresses = stretches.flatMap((stretch) => stretch.addresses ?? []);
    const find = (name: string, on?: string, message?: string): string | undefined => {
      const ofBranch = on ? branches.taskOf(root, on) : undefined;
      const work = { key: `${key}:${name}`, place: placeOf(root), message, branch: on, addresses, ofBranch };
      return tasks.note(taskOf(work, finder), root, on);
    };
    if (!commits.length) {
      for (const stretch of stretches) {
        const task = find(String(stretch.began), stretch.branch);
        entries.push(...entriesOf(session, stretch, times.get(stretch), new Map([[task, 1]]), options));
      }
      continue;
    }
    const each = partsOf(commits);
    const found = commits.map(({ id, message }) => find(id, branch, message));
    const shares = new Map<string | undefined, number>();
    for (const [at, task] of found.entries()) shares.set(task, (shares.get(task) ?? 0) + each[at]!);
    const led = stretches.flatMap((stretch) => entriesOf(session, stretch, times.get(stretch), shares, options));
    entries.push(...led);
    const { agents, own, cost, tokens, unpriced } = sum(led);
    for (const [at, commit] of commits.entries()) {
      const part = each[at]!;
      const took = { agents: agents * part, own: own * part, cost: cost * part, tokens: tokens * part, unpriced: unpriced * part };
      made.push({ commit, session, task: found[at], ...took });
    }
  }
  made.sort((a, b) => a.commit.at - b.commit.at);
  const ofBranch = (root: string, branch: string) => branches.taskOf(root, branch)?.key;
  return { entries, tasks: tasks.named(made), commits: made, taskOf: ofBranch };
}

/** The tasks found so far. */
class Tasks {
  private known = new Map<string, Task>();
  /** The branches each was worked on; none among them for work without one. */
  private on = new Map<string, Map<string, { root: string; branch?: string }>>();

  constructor(private branches: Branches) {}

  note(task: Task | undefined, root: string, branch?: string): string | undefined {
    if (!task) return undefined;
    // An address says more of a task than its id alone.
    const { key } = task;
    this.known.set(key, { ...task, ...this.known.get(key), ...(task.url && { url: task.url, at: task.at }) });
    const on = this.on.get(key) ?? new Map<string, { root: string; branch?: string }>();
    this.on.set(key, on.set(`${root}\n${branch ?? ""}`, { root, branch }));
    return key;
  }

  /** With what each is about: its branch says that best if it had one to itself, or else its largest commit. */
  named(commits: Commit[]): Map<string, KnownTask> {
    const largest = new Map<string, WorkCommit>();
    for (const { commit, task } of commits) {
      if (task && commit.lines > (largest.get(task)?.lines ?? -1)) largest.set(task, commit);
    }
    const title = (key: string, task: Task): string => {
      if (task.title !== undefined) return task.title;
      const [only, ...more] = [...this.on.get(key)!.values()];
      if (only?.branch && !more.length && this.branches.taskOf(only.root, only.branch)?.key === key) {
        // `Shop 12 login` says no more than its id does.
        const name = titleOf(only.branch);
        if (!/\d/.test(name)) return name;
      }
      const message = largest.get(key)?.message;
      return message ? subjectOf(message, task.id) : "";
    };
    return new Map([...this.known].map(([key, task]) => [key, { ...task, title: title(key, task) }]));
  }
}

/** A stretch with the user's time before it, by day and task. */
function entriesOf(
  session: Session,
  stretch: Stretch,
  own: [from: number, to: number] | undefined,
  shares: Map<string | undefined, number>,
  options: Options,
): Entry[] {
  const days = new Map<number, { agents: number; own: number }>();
  const spread = (from: number, to: number, what: "agents" | "own") => {
    for (let at = from; at < to; ) {
      const day = dayOf(at);
      const end = Math.min(to, nextDay(day));
      const known = days.get(day) ?? { agents: 0, own: 0 };
      known[what] += end - at;
      days.set(day, known);
      at = end;
    }
  };
  if (own) spread(...own, "own");
  spread(stretch.began, stretch.ended, "agents");
  const lasted = stretch.ended - stretch.began;
  if (!days.has(dayOf(stretch.began))) days.set(dayOf(stretch.began), { agents: 0, own: 0 });

  let [cost, tokens, unpriced] = [0, 0, 0];
  const models = new Map<string, number>();
  for (const used of stretch.tokens) {
    const count = used.input + used.cache_read + used.cache_write + used.output;
    const price = options.priceOf(session.agent, used);
    tokens += count;
    if (price === undefined) unpriced += count;
    cost += price ?? 0;
    models.set(used.model, (models.get(used.model) ?? 0) + (price ?? 0));
  }
  const entries: Entry[] = [];
  for (const [day, time] of days) {
    // What it took goes with the time; all of it where that was none.
    const part = lasted ? time.agents / lasted : 1;
    for (const [task, share] of shares) {
      const of = part * share;
      entries.push({
        day,
        session,
        task,
        agents: time.agents * share,
        own: time.own * share,
        cost: cost * of,
        tokens: tokens * of,
        unpriced: unpriced * of,
        models: new Map([...models].map(([model, price]) => [model, price * of])),
        ended: Math.min(stretch.ended, nextDay(day) - 1),
      });
    }
  }  return entries;
}
