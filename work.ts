// What there is to count: sessions as they are kept, the work in them by day,
// and what that adds up to.

import type { AgentKind, WorkCommit, WorkTokens } from "floon";

export const MINUTE = 60_000;

export interface Stretch {
  began: number;
  ended: number;
  branch?: string;
  /** The addresses in its prompt. */
  addresses?: string[];
  tokens: WorkTokens[];
}

/** What is kept of a session. */
export interface Session {
  key: string;
  agent: AgentKind;
  /** The project's folder and name. */
  root: string;
  project: string;
  title: string;
  stretches: Stretch[];
  commits: WorkCommit[];
}

/** An amount of work on one day. */
export interface Entry {
  /** The day's midnight, here. */
  day: number;
  session: Session;
  task?: string;
  /** The agent's time and the user's, in milliseconds. */
  agents: number;
  own: number;
  /** In dollars, as far as the prices are known. */
  cost: number;
  tokens: number;
  /** Tokens of models without a known price. */
  unpriced: number;
  models: Map<string, number>;
  ended: number;
}

/** The midnight `at` comes after, here. */
export function dayOf(at: number): number {
  return new Date(at).setHours(0, 0, 0, 0);
}

/** The next day's; days are not all as long. */
export function nextDay(day: number, by = 1): number {
  const date = new Date(day);
  return date.setDate(date.getDate() + by);
}

export interface Sum {
  agents: number;
  own: number;
  cost: number;
  tokens: number;
  unpriced: number;
  /** When it was last worked on. */
  last: number;
  days: Set<number>;
  /** What the projects are called. */
  projects: Set<string>;
}

export function sum(entries: Entry[]): Sum {
  const all: Sum = { agents: 0, own: 0, cost: 0, tokens: 0, unpriced: 0, last: 0, days: new Set(), projects: new Set() };
  for (const entry of entries) {
    all.agents += entry.agents;
    all.own += entry.own;
    all.cost += entry.cost;
    all.tokens += entry.tokens;
    all.unpriced += entry.unpriced;
    all.last = Math.max(all.last, entry.ended);
    all.projects.add(entry.session.project);
    if (entry.agents + entry.own > 0) all.days.add(entry.day);
  }
  return all;
}

export function groupBy<K>(entries: Entry[], by: (entry: Entry) => K | undefined): Map<K, Entry[]> {
  const groups = new Map<K, Entry[]>();
  for (const entry of entries) {
    const key = by(entry);
    if (key === undefined) continue;
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return groups;
}
