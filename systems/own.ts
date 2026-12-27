// Ids of the user's own, by the pattern in the settings: its first group, or
// all it matches.

import type { System, Task } from "./system";

export function own(pattern: RegExp): System {
  const find = (text: string): Task | undefined => {
    const found = pattern.exec(text);
    const id = found && (found[1] ?? found[0]);
    return id ? { key: `own:${id}`, id } : undefined;
  };
  return { inText: find, inBranch: find };
}
