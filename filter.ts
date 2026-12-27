// What the page is narrowed down to: a time, a project, an agent, and what is
// searched for. All of the page follows it.

import type { AgentKind } from "floon";
import type { Days, Period } from "./period";
import type { Report } from "./report";
import { AGENTS } from "./words";
import type { Entry, Session } from "./work";

export interface Filter {
  period: Period;
  /** The folder of a project; undefined for all. */
  root?: string;
  agent?: AgentKind;
  /** What is searched for, as typed. */
  text: string;
}

/** What a piece of work is listed by: its task, or its session without one. */
export const groupOf = ({ task, session }: Entry): string | Session => task ?? session;

/** What can be found of each task and session, in lower case. */
type Index = Map<string | Session, string>;
const indexes = new WeakMap<Report, Index>();

/** Made once for each report, when somebody first searches. */
function indexOf(report: Report): Index {
  const known = indexes.get(report);
  if (known) return known;
  const words = new Map<string | Session, Set<string>>();
  const say = (of: string | Session, ...what: (string | undefined)[]) => {
    const said = words.get(of) ?? new Set();
    words.set(of, said);
    for (const one of what) if (one) said.add(one);
  };
  for (const entry of report.entries) {
    const { session } = entry;
    say(groupOf(entry), session.title, session.project, AGENTS[session.agent]);
  }
  for (const { task, session, commit } of report.commits) say(task ?? session, commit.message);
  for (const [key, { id, title, url }] of report.tasks) say(key, id, title, url);
  const index: Index = new Map([...words].map(([of, said]) => [of, [...said].join("\n").toLowerCase()]));
  indexes.set(report, index);
  return index;
}

/** The entries of these days that the rest of a filter leaves. */
export function filtered(report: Report, { root, agent, text }: Omit<Filter, "period">, { from, to }: Days): Entry[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  let found: Set<string | Session> | undefined;
  if (words.length) {
    found = new Set();
    // Each word somewhere, in any order.
    for (const [of, said] of indexOf(report)) if (words.every((word) => said.includes(word))) found.add(of);
  }
  return report.entries.filter(
    (entry) =>
      entry.day >= from &&
      entry.day <= to &&
      (root === undefined || entry.session.root === root) &&
      (agent === undefined || entry.session.agent === agent) &&
      (!found || found.has(groupOf(entry))),
  );
}

/** The projects there is work of, by folder, those worked on last first; two of a name with the folder they are in. */
export function projectsOf(report: Report): Map<string, string> {
  const last = new Map<string, { name: string; at: number }>();
  for (const { session, ended } of report.entries) {
    const known = last.get(session.root);
    if (!known || known.at < ended) last.set(session.root, { name: session.project, at: ended });
  }
  const names = [...last.values()].map(({ name }) => name);
  const twice = new Set(names.filter((name, at) => names.indexOf(name) !== at));
  return new Map(
    [...last]
      .sort(([, a], [, b]) => b.at - a.at)
      .map(([root, { name }]) => [root, twice.has(name) ? `${name} (${root.split("/").slice(-2, -1)[0]})` : name]),
  );
}

/** The agents that did any of it. */
export function agentsOf(report: Report): AgentKind[] {
  const did = new Set(report.entries.map(({ session }) => session.agent));
  return (Object.keys(AGENTS) as AgentKind[]).filter((agent) => did.has(agent));
}
