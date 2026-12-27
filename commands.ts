// What the commands answer: for the user to paste elsewhere, and for an agent
// that asks in a terminal.

import type { KnownTask, Report } from "./report";
import { called } from "./period";
import { nameOf, summary } from "./view";
import { costing, date, lasting } from "./words";
import { type Entry, type Sum, dayOf, groupBy, sum } from "./work";

interface Answer {
  message: string;
  copy: string;
}

/** What it took, in a line. */
const took = (all: Sum): string => {
  const own = all.own > 0 ? `, you about ${lasting(all.own)}` : "";
  return `agents ${lasting(all.agents)}${own}, ${costing(all)}`;
};

/** The task of the branch checked out in `root`, or else the one worked on last there. */
export function currentTask(report: Report, root: string, branch?: string): KnownTask | undefined {
  const ofBranch = branch ? report.taskOf(root, branch) : undefined;
  if (ofBranch && report.entries.some(({ task }) => task === ofBranch)) return report.tasks.get(ofBranch);
  let last: Entry | undefined;
  for (const entry of report.entries) {
    if (entry.session.root === root && entry.task && entry.ended > (last?.ended ?? 0)) last = entry;
  }
  return last && report.tasks.get(last.task!);
}

/** What a task took so far. */
export function ofTask(report: Report, task: KnownTask): Answer {
  const entries = report.entries.filter((entry) => entry.task === task.key);
  const commits = report.commits.filter((commit) => commit.task === task.key);
  return { message: `${nameOf(task)}: ${took(sum(entries))}`, copy: summary(task, entries, commits) };
}

/** What was done today in all projects, by task. */
export function ofToday(report: Report, now = Date.now()): Answer {
  const entries = report.entries.filter(({ day }) => day === dayOf(now));
  if (!entries.length) throw new Error("No agent worked today yet");
  const all = sum(entries);
  const groups = [...groupBy(entries, ({ task, session }) => task ?? session)].map(([of, entries]) => {
    const name = typeof of === "string" ? nameOf(report.tasks.get(of)!) : of.title;
    const work = sum(entries);
    return { line: `- ${name} (${[...work.projects].join(", ")}): ${took(work)}`, work };
  });
  groups.sort((a, b) => b.work.agents + b.work.own - (a.work.agents + a.work.own));
  return {
    message: `${called("Today")}: ${took(all)}`,
    copy: [`${date(now)}: ${took(all)}`, "", ...groups.map(({ line }) => line)].join("\n"),
  };
}
