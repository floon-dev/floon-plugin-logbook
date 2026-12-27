// The ticket systems Logbook knows, and what they find together.

import { clickUp } from "./clickup";
import { gitHub } from "./github";
import { gitLab } from "./gitlab";
import { jira } from "./jira";
import { keys } from "./keys";
import { linear } from "./linear";
import { numbered } from "./numbers";
import { own } from "./own";
import type { Part, Place, System, Task } from "./system";

export type { Place, System, Task } from "./system";

/** In order: the first that finds something is believed. The surest come first. */
const SYSTEMS: System[] = [
  clickUp,
  jira,
  linear,
  keys,
  gitHub,
  gitLab,
  // `#12` with any other host, or none: a task without a page.
  numbered({ is: () => true }),
];

/** Something like `host.name/path`, up to its `?` or `#`. */
const ADDRESS = /(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,}(?::\d+)?\/[^\s<>"'`()[\]{}?#]*)(?:[?#][^\s<>"'`()[\]{}]*)?/gi;

/** The addresses in `text`, without what may be private in them. */
export const addressesIn = (text: string): string[] =>
  [...new Set([...text.matchAll(ADDRESS)].map(([, address]) => address!.replace(/[.,:;!]+$/, "")))];

/** Finds tasks, in every way the systems know. */
export class Finder {
  private systems: System[];

  /** `pattern` is that of the user's own ids. */
  constructor(pattern?: RegExp, systems = SYSTEMS) {
    this.systems = pattern ? [own(pattern), ...systems] : systems;
  }

  inMessage(message: string, place: Place): Task | undefined {
    const end = message.search(/\n|$/);
    const parts: [Part, string][] = [
      ["subject", message.slice(0, end)],
      ["body", message.slice(end)],
    ];
    for (const [part, text] of parts) {
      const plain = text.replace(ADDRESS, " ");
      const task = this.first((system) => system.inText?.(plain, part, place)) ?? this.byAddresses(addressesIn(text))[0];
      if (task) return task;
    }
    return undefined;
  }

  inBranch(branch: string, place: Place): Task | undefined {
    return this.first((system) => system.inBranch?.(branch, place));
  }

  /** The tasks these lead to, each once. */
  byAddresses(addresses: string[]): Task[] {
    const found = new Map<string, Task>();
    for (const address of addresses) {
      const url = URL.parse(`https://${address}`);
      const task = url && this.first((system) => system.byAddress?.(url));
      if (task) found.set(task.key, task);
    }
    return [...found.values()];
  }

  private first(find: (system: System) => Task | undefined): Task | undefined {
    for (const system of this.systems) {
      const task = find(system);
      if (task) return task;
    }
    return undefined;
  }
}
