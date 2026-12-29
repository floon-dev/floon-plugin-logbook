// The page: what was done in a time, by day and task, and all about one task
// or session.

import type { Action, Block, Cells, Choice, PluginFigure, PluginQuestion, Point, Shown } from "floon";
import { type Filter, agentsOf, filtered, projectsOf } from "./filter";
import { type Period, NAMED, between, called, daysOf, typed } from "./period";
import type { Commit, KnownTask, Report } from "./report";
import { subjectOf } from "./tasks";
import { AGENTS, costing, count, date, dates, dollars, lasting, lately, weekday } from "./words";
import { type Entry, type Sum, dayOf, groupBy, nextDay, sum } from "./work";

/** Rows of a table before the button for all. */
const MOST_ROWS = 12;
const MOST_COMMITS = 100;
const MOST_ALL = 500;
/** More days than this are told by week. */
const MOST_DAYS = 45;
const HOUR = 60 * 60 * 1000;
const MOST_PROJECTS = 40;
const ALL = "All";
/** Stands for the id of a branch. */
const BRANCH = "branch";
/** Always both, in this order: each keeps its color. */
const WHO = ["Agents", "You"];

/** What stands first. */
const ORDERS = {
  time: { title: "Most time", by: (a: Sum, b: Sum) => b.agents + b.own - (a.agents + a.own) || b.cost - a.cost },
  cost: { title: "Most cost", by: (a: Sum, b: Sum) => b.cost - a.cost },
  last: { title: "Latest", by: (a: Sum, b: Sum) => b.last - a.last },
};

/** What a page shows, by the project it is in. */
export interface Page extends Filter {
  order: keyof typeof ORDERS;
  /** The time before a column of the chart was chosen. */
  before?: Period;
  /** The task or session looked at. */
  open?: { task: string } | { session: string };
  all: Set<string>;
}

export const newPage = (root?: string): Page => ({ period: "30 days", root, text: "", order: "time", all: new Set() });

export interface Known {
  report: Report;
  /** The folder of the page's project. */
  root: string;
  /** What it is called. */
  project?: string;
  /** Sessions read of those there are, while it reads. */
  reading?: { done: number; total: number };
  problem?: string;
  /** Asks the user, who may cancel; gives what they filled in. */
  ask(question: PluginQuestion): Promise<Record<string, unknown> | undefined>;
}

export function page(known: Known, at: Page, now = Date.now()): Shown {
  const { report } = known;
  if (at.open) {
    const about = "task" in at.open ? ofTask(report, at.open.task, at, now) : ofSession(report, at.open.session, at, now);
    if (about) return about;
    at.open = undefined;
  }
  return overview(known, at, now);
}

function overview(known: Known, at: Page, now: number): Shown {
  const { report, reading, problem } = known;
  const days = daysOf(at.period, now);
  const entries = filtered(report, at, days);
  const all = sum(entries);
  const byTask = ranked(groupBy(entries, ({ task }) => task), at);
  const without = ranked(groupBy(entries, ({ task, session }) => (task ? undefined : session)), at);
  const widest = Math.max(0, ...byTask.map(([key]) => (report.tasks.get(key)!.id ?? BRANCH).length));
  // The columns of both tables line up.
  const widths = widthsOf([...byTask, ...without].map(([, all]) => amounts(all, now)));
  const everywhere = at.root === undefined;
  const inTasks = byTask.reduce((time, [, { agents }]) => time + agents, 0);

  return [
    filters(known, at, byTask.length, without.length, now),
    at.before && {
      type: "buttons",
      buttons: { [`← ${called(at.before)}`]: () => void Object.assign(at, { period: at.before, before: undefined }) },
    },
    reading && {
      type: "progress",
      title: `Reading ${count(reading.total, "session")}`,
      done: reading.done / Math.max(reading.total, 1),
    },
    problem && { type: "text", text: problem, tone: "warning" },
    entries.length === 0
      ? !reading && nothing(report, at)
      : [
          figures(all, {
            title: "Tasks",
            value: String(byTask.length),
            detail: `${Math.round((100 * inTasks) / Math.max(all.agents, 1))}% of work`,
          }),
          days.from < days.to &&
            overTime(entries, days.from || Math.min(...all.days), days.to, (from, to) => {
              at.before ??= at.period;
              at.period = { from, to: Math.min(to, dayOf(now)) };
            }),
          byTask.length > 0 &&
            table(at, now, widths, "tasks", [count(byTask.length, "task"), everywhere && "Project"], byTask, ([key, { projects }]) => {
              const task = report.tasks.get(key)!;
              // Ids line up, and the titles after them.
              const name = `${(task.id ?? BRANCH).padEnd(widest)}  ${task.title}`.trimEnd();
              return [[name, everywhere && [...projects].join(", ")], () => void (at.open = { task: key })];
            }),
          without.length > 0 &&
            table(at, now, widths, "sessions", [`${count(without.length, "session")} without a task`, everywhere && "Project"], without, ([session]) => [
              [session.title, everywhere && session.project],
              () => void (at.open = { session: session.key }),
            ]),
          note(all),
        ],
  ];
}

/** The field to search in, and what else narrows the page down. */
function filters({ report, root, project, ask }: Known, at: Page, tasks: number, sessions: number, now: number): Block {
  const time = (period: Period) => void Object.assign(at, { period, before: undefined });
  const times: Record<string, Action> = {};
  for (const name of NAMED) times[name] = () => time(name);
  times[called(at.period)] ??= () => {};
  times["Choose dates…"] = async () => {
    const { from, to } = daysOf(at.period, now);
    const field = (id: string, title: string, value: string) => ({ id, title, kind: "text" as const, value });
    const said = await ask({
      title: "Which days?",
      text: "Leave From empty to begin at the start, and To to end today.",
      fields: [field("from", "From", from ? typed(from) : ""), field("to", "To", typed(to))],
      confirm: "Show",
    });
    const text = (day: unknown) => (day === undefined ? undefined : String(day));
    if (said) time(between(text(said.from), text(said.to), now));
  };
  const choices: Choice[] = [{ title: "Time", options: times, chosen: called(at.period) }];
  // The page's own project is there also without work.
  const projects = new Map([[root, project ?? "This project"], ...projectsOf(report)]);
  if (projects.size > 1) {
    const options: Record<string, Action> = { [ALL]: () => void (at.root = undefined) };
    for (const [folder, name] of [...projects].slice(0, MOST_PROJECTS)) options[name] = () => void (at.root = folder);
    choices.push({ title: "Project", options, chosen: at.root === undefined ? ALL : projects.get(at.root) });
  }
  const agents = agentsOf(report);
  if (agents.length > 1) {
    const options: Record<string, Action> = { [ALL]: () => void (at.agent = undefined) };
    for (const agent of agents) options[AGENTS[agent]] = () => void (at.agent = agent);
    choices.push({ title: "Agent", options, chosen: at.agent ? AGENTS[at.agent] : ALL });
  }
  const orders = Object.entries(ORDERS) as [Page["order"], { title: string }][];
  choices.push({
    title: "Sort",
    options: Object.fromEntries(orders.map(([order, { title }]) => [title, () => void (at.order = order)])),
    chosen: ORDERS[at.order].title,
  });
  return {
    type: "filters",
    search: {
      text: at.text,
      hint: "Search tasks, commits, sessions",
      found: at.text.trim() ? count(tasks + sessions, "result") : undefined,
      action: (text) => void (at.text = text),
    },
    choices,
  };
}

/** Says that nothing is left, and looks further where that finds something. */
function nothing(report: Report, at: Page): Shown {
  const text = at.text.trim();
  if (!text) return { type: "text", text: "No agent worked here in this time", tone: "quiet" };
  const further = filtered(report, { text }, { from: 0, to: Infinity }).length > 0;
  return [
    { type: "text", text: `Nothing found for “${text}”${further ? " here in this time" : ""}`, tone: "quiet" },
    further && {
      type: "buttons",
      buttons: {
        "Search all projects and all time": () => void Object.assign(at, { period: "All time", before: undefined, root: undefined, agent: undefined }),
      },
    },
  ];
}

/** What the numbers are, for who wonders. */
function note({ unpriced }: Sum): Block {
  const unknown = unpriced > 0 ? " Models without a known price are left out, or shown as ?." : "";
  return {
    type: "text",
    text: `Cost is at API prices, not what a subscription costs. Your time is estimated from short pauses.${unknown}`,
    tone: "quiet",
  };
}

export const nameOf = ({ id, title }: KnownTask): string => [id, title].filter(Boolean).join("  ");

/** The groups with what they add up to, in the page's order. */
function ranked<K>(groups: Map<K, Entry[]>, { order }: Page): [K, Sum][] {
  const all = [...groups].map(([key, entries]): [K, Sum] => [key, sum(entries)]);
  return all.sort(([, a], [, b]) => ORDERS[order].by(a, b));
}

function figures(all: Sum, last: PluginFigure): Block {
  return {
    type: "figures",
    figures: [
      { title: WHO[0]!, value: lasting(all.agents), detail: count(all.days.size, "day") },
      { title: WHO[1]!, value: lasting(all.own), detail: "estimated" },
      { title: "Cost", value: costing(all), detail: "at API prices" },
      last,
    ],
  };
}

/** Columns for the days from `from` to `to`, or for weeks where those are many. `choose` is given the days of one. */
function overTime(entries: Entry[], from: number, to: number, choose?: (from: number, to: number) => void): Block[] {
  const byWeek = (to - from) / (24 * HOUR) > MOST_DAYS;
  const start = (day: number) => (byWeek ? nextDay(day, -((new Date(day).getDay() + 6) % 7)) : day);
  const groups = groupBy(entries, ({ day }) => start(day));
  const short = !byWeek && (to - from) / (24 * HOUR) < 6.5;
  const points: Point[] = [];
  for (let day = start(from); day <= to; day = nextDay(day, byWeek ? 7 : 1)) {
    const { agents, own, cost } = sum(groups.get(day) ?? []);
    const start = day;
    const what = [`agents ${lasting(agents)}`, `you ${lasting(own)}`, dollars(cost)];
    points.push({
      title: short ? weekday(day) : date(day),
      values: [agents / HOUR, own / HOUR],
      detail: lasting(agents + own),
      hint: agents + own > 0 ? `${byWeek ? "week: " : ""}${what.join(", ")}` : "nothing",
      ...(choose && agents + own > 0 && { action: () => choose(start, byWeek ? nextDay(start, 6) : start) }),
    });
  }
  return [
    { type: "heading", text: byWeek ? "By week" : "By day" },
    { type: "chart", over_time: true, series: WHO, points },
  ];
}

type Columns = (string | false)[];

/** How long it took, for how much, and when it was last. */
const amounts = (all: Sum, now: number): string[] => [lasting(all.agents), lasting(all.own), costing(all), lately(all.last, now)];

/** The width of each column of `rows`. */
function widthsOf(rows: string[][]): number[] {
  const widths: number[] = [];
  for (const row of rows) row.forEach((cell, at) => (widths[at] = Math.max(widths[at] ?? 0, cell.length)));
  return widths;
}

/** A table of what was worked on, headed by how much that is, with how long and for how much. */
function table<K>(
  at: Page,
  now: number,
  widths: number[],
  name: string,
  columns: Columns,
  groups: [K, Sum][],
  row: (group: [K, Sum]) => [cells: Columns, open: Action],
): Shown {
  const shown = groups.slice(0, at.all.has(name) ? MOST_ALL : MOST_ROWS);
  const number = (title: string) => ({ title, number: true });
  const rows = shown.map((group): Cells => {
    const [cells, action] = row(group);
    const [, all] = group;
    const numbers = amounts(all, now).map((amount, column) => amount.padStart(widths[column]!));
    return { cells: [...cells.filter((cell) => cell !== false), ...numbers], action };
  });
  return [
    {
      type: "table",
      columns: [...columns.filter((title) => title !== false), ...[...WHO, "Cost", "Last"].map(number)],
      rows,
    },
    groups.length > shown.length && {
      type: "buttons",
      buttons: { [`Show all ${groups.length} ${name}`]: () => void at.all.add(name) },
    },
  ];
}

function ofTask(report: Report, key: string, at: Page, now: number): Shown {
  const task = report.tasks.get(key);
  const entries = report.entries.filter((entry) => entry.task === key);
  if (!task || !entries.length) return undefined;
  const { url } = task;
  const commits = report.commits.filter((commit) => commit.task === key);
  return about(at, entries, {
    heading: nameOf(task),
    buttons: {
      ...(url && { [`Open in ${task.at ?? "the browser"}`]: () => ({ open: url }) }),
      "Copy summary": () => ({ copy: summary(task, entries, commits), message: "Copied the summary" }),
    },
    after: made(commits, now, task.id),
  });
}

/** The commits, the latest first, each with what it took. */
function made(commits: Commit[], now: number, id?: string): Shown {
  if (!commits.length) return undefined;
  const number = (title: string) => ({ title, number: true });
  const rows = commits.slice(-MOST_COMMITS).reverse();
  return {
    type: "table",
    columns: [count(commits.length, "commit"), ...[...WHO, "Cost", "Date"].map(number)],
    rows: rows.map(({ commit, ...work }) => ({
      cells: [subjectOf(commit.message, id), lasting(work.agents), lasting(work.own), costing(work), lately(commit.at, now)],
    })),
  };
}

function ofSession(report: Report, key: string, at: Page, now: number): Shown {
  const entries = report.entries.filter(({ session, task }) => session.key === key && !task);
  const session = entries[0]?.session;
  if (!session) return undefined;
  return about(at, entries, {
    heading: session.title,
    before: "What this session did without a task: no commit, branch or link says which.",
    buttons: {},
    after: made(report.commits.filter((commit) => commit.session.key === key && !commit.task), now),
  });
}

interface About {
  heading: string;
  before?: string;
  buttons: Record<string, Action>;
  after?: Shown;
}

function about(at: Page, entries: Entry[], { heading, before, buttons, after }: About): Shown {
  const all = sum(entries);
  const days = [...all.days].sort((a, b) => a - b);
  const [first, last] = [days[0] ?? dayOf(all.last), days.at(-1) ?? dayOf(all.last)];
  const agents = ranked(groupBy(entries, ({ session }) => session.agent), at);
  const models = new Map<string, number>();
  for (const entry of entries) for (const [model, cost] of entry.models) models.set(model, (models.get(model) ?? 0) + cost);
  const costs = [...models].filter(([, cost]) => cost > 0).sort((a, b) => b[1] - a[1]);
  return [
    { type: "buttons", buttons: { "← Back": () => void (at.open = undefined), ...buttons } },
    heading,
    before && { type: "text", text: before, tone: "quiet" },
    figures(all, {
      title: "When",
      value: dates(first, last),
      detail: agents.map(([agent]) => AGENTS[agent]).join(", "),
    }),
    days.length > 1 && overTime(entries, first, last),
    costs.length > 1 && [
      { type: "heading", text: "Cost by model" },
      {
        type: "chart",
        series: ["Cost"],
        points: costs.slice(0, 8).map(([model, cost]) => ({ title: model, values: [cost], detail: dollars(cost) })),
      },
    ],
    after,
  ];
}

/** A task in a few lines, for a ticket or an invoice. */
export function summary(task: KnownTask, entries: Entry[], commits: Commit[]): string {
  const all = sum(entries);
  const days = [...all.days].sort((a, b) => a - b);
  const [first, last] = [days[0] ?? all.last, days.at(-1) ?? all.last];
  const lines = [
    nameOf(task),
    ...(task.url ? [task.url] : []),
    "",
    `When: ${dates(first, last)} (${count(all.days.size, "day")})`,
    `Agents: ${lasting(all.agents)}`,
    `Me: about ${lasting(all.own)}`,
    `Cost: ${costing(all)} at API prices`,
  ];
  if (commits.length) {
    lines.push("", "Commits:", ...commits.map(({ commit }) => `- ${subjectOf(commit.message, task.id)}`));
  }
  return lines.join("\n");
}
