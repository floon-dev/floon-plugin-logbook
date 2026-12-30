// Logbook: what was done in each session, by task. The parts:
//
//   reader.ts, store.ts     what floon tells of each session, and keeping it
//   systems/                how tasks are named: ClickUp, GitHub, Jira, …
//   tasks.ts, branches.ts   where to look for the task of a piece of work
//   commits.ts, own-time.ts which work led to a commit; the user's own time
//   costs.ts                what the tokens cost, as floon says
//   report.ts               all of it together, by task and day
//   view.ts                 the page
//   commands.ts             what the commands answer
//   filter.ts, period.ts    what it is narrowed down to

import { floon, type ProjectId } from "floon";
import { currentTask, ofTask, ofToday } from "./commands";
import { fillCosts } from "./costs";
import { locate, placeOf } from "./places";
import { Reader } from "./reader";
import { type Report, report } from "./report";
import { Store } from "./store";
import { Finder } from "./systems";
import { newPage, page } from "./view";
import { MINUTE } from "./work";

const VIEW = "logbook";

const store = new Store(floon.data);
const loaded = store.load();

let known: Report | undefined;

/** Something is new: it is counted again once somebody looks. */
function changed(): void {
  known = undefined;
  floon.refresh(VIEW);
}

/** Projects a command is asked about: as good as looked at. */
let asked: ProjectId[] = [];

const reader = new Reader(store, () => [...floon.openFor(VIEW), ...asked], changed);

/** Why the settings do not work, if so. */
let problem: string | undefined;

async function counted(): Promise<Report> {
  if (known) return known;
  const { pause, ids } = await floon.settings<{ pause: number; ids?: string }>();
  let pattern: RegExp | undefined;
  problem = undefined;
  try {
    pattern = ids ? new RegExp(ids) : undefined;
  } catch {
    problem = `The setting Task ids is no regular expression: ${ids}`;
  }
  known = report([...store.sessions.values()], {
    pause: Math.max(pause, 0) * MINUTE,
    finder: new Finder(pattern),
    placeOf,
  });
  return known;
}

/** Prices kept tokens floon did not price when it read them. */
async function priceKept(): Promise<void> {
  try {
    const priced = await fillCosts(store.sessions.values(), async (agent, tokens) => {
      const { costs } = await floon.call("agent.price_tokens", { agent, tokens });
      return costs;
    });
    await Promise.all(priced.map((session) => store.save(session)));
    if (priced.length) changed();
  } catch (error) {
    console.error("The kept tokens were not priced:", error);
  }
}

floon.view(VIEW, async ({ project, keep }) => {
  await loaded;
  // What changed while nobody looked is read now.
  void reader.read();
  const { workspace } = await floon.now("workspace.changed");
  const { root = "", name } = workspace.projects.find(({ id }) => id === project) ?? {};
  // Of all projects: the page may show them all.
  await locate(workspace.projects.map(({ root }) => root), changed);
  const at = keep(() => newPage(root));
  return page({ report: await counted(), root, project: name, reading: reader.progress, problem, ask: floon.ask }, at);
});

/** Longer than this a command does not wait for what is new. */
const MOST_WAIT = 20_000;

/** All there is, with the latest. */
async function latest(): Promise<Report> {
  await loaded;
  const { workspace } = await floon.now("workspace.changed");
  await locate(workspace.projects.map(({ root }) => root), changed);
  asked = workspace.projects.map(({ id }) => id);
  try {
    await Promise.race([reader.read(), Bun.sleep(MOST_WAIT)]);
  } finally {
    asked = [];
  }
  return counted();
}

floon.command("summary", async ({ project }) => {
  const { workspace } = await floon.now("workspace.changed");
  const at = workspace.projects.find(({ id }) => id === project);
  if (!at) throw new Error("Choose a project first");
  const { activity } = await floon.now("workspace.activity");
  const report = await latest();
  const task = currentTask(report, at.root, activity.branches[at.id]);
  if (!task) throw new Error(`No task was found in ${at.name}`);
  return ofTask(report, task);
});

floon.command("today", async () => ofToday(await latest()));

floon.on("plugin.settings", changed);

await loaded;
void priceKept();
// floon fetches the prices once a week, and may not have them yet.
setInterval(() => void priceKept(), 60 * MINUTE);
reader.start();
