// What branches are for, by what was committed on them.

import type { Finder, Place, Task } from "./systems";
import { asTask, isShared } from "./tasks";
import type { Stretch } from "./work";

/** The branch most of a batch was done on. */
export function branchOf(stretches: Stretch[]): string | undefined {
  const time = new Map<string, number>();
  for (const { branch, began, ended } of stretches) {
    if (branch) time.set(branch, (time.get(branch) ?? 0) + ended - began + 1);
  }
  return [...time].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** A branch made for one thing is a task, or that of the only id on it. */
export class Branches {
  private found = new Map<string, Map<string, Task>>();

  constructor(
    private finder: Finder,
    private placeOf: (root: string) => Place,
  ) {}

  private nameOf = (root: string, branch: string): string => `${root}\n${branch}`;

  /** Something was done on `branch`, with these messages if it was committed. */
  note(root: string, branch: string, messages: string[]): void {
    if (isShared(branch)) return;
    const name = this.nameOf(root, branch);
    const tasks = this.found.get(name) ?? new Map<string, Task>();
    this.found.set(name, tasks);
    for (const message of messages) {
      const task = this.finder.inMessage(message, this.placeOf(root));
      if (task) tasks.set(task.key, task);
    }
  }

  /** The task `branch` is for; none where work for several comes together. */
  taskOf(root: string, branch: string): Task | undefined {
    const found = this.found.get(this.nameOf(root, branch));
    if (!found || found.size > 1) return undefined;
    return [...found.values()][0] ?? asTask(branch, this.placeOf(root));
  }
}
