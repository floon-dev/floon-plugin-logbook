import { expect, test } from "bun:test";
import { costOf, tableOf } from "./prices";
import { report } from "./report";
import { Finder } from "./systems";
import { newPage, page, summary } from "./view";
import { dollars, lasting } from "./words";


const MINUTE = 60_000;
const now = new Date(2026, 11, 20, 12).getTime();
const began = now - 90 * MINUTE;
const tokens = { model: "m", requests: 1, input: 1e6, cache_read: 0, cache_write: 0, cache_write_hour: 0, output: 0 };
const known = report(
  [
    {
      key: "a",
      agent: "codex",
      root: "/src/shop",
      project: "shop",
      title: "The login",
      stretches: [{ began, ended: began + 70 * MINUTE, tokens: [tokens] }],
      commits: [{ id: "c", at: began + 60 * MINUTE + 10 * MINUTE, message: "#12 Fix the login", lines: 3, by_agent: true }],
    },
  ],
  { pause: 5 * MINUTE, finder: new Finder(), placeOf: (root) => ({ root, repository: "github.com/acme/shop" }), priceOf: () => 4.2 },
);

const ask = async () => ({ from: "2026-12-01", to: "12-14" });
/** As text; what can be chosen has its name in it. */
const text = (of: unknown) => JSON.stringify(of, (_, value) => (typeof value === "function" ? "does" : value));
const shown = (root: string, at = newPage(root)) => text(page({ report: known, root, ask }, at, now));

test("the page shows the project's tasks, and one of them", () => {
  expect(shown("/src/shop")).toContain('["#12  Fix the login","1 h 10","–","$4.20","Dec 20"]');
  expect(shown("/src/other")).toContain("No agent worked here");
  const at = { ...newPage("/src/shop"), open: { task: "issue:github.com/acme/shop#12" } };
  expect(shown("/src/shop", at)).toContain("Commits (1)");
  // One that is gone leads back.
  expect(shown("/src/shop", { ...newPage("/src/shop"), open: { task: "gone" } })).toContain("Tasks (1)");
});

test("a search finds a task by its id, its commits and its session", () => {
  const search = (text: string, root?: string) => shown("/src/shop", { ...newPage(root), text });
  for (const text of ["#12", "LOGIN fix", "the login", "codex"]) expect(search(text)).toContain("Tasks (1)");
  expect(search("login")).toContain('"found":"1 result"');
  expect(search("logout")).toContain("Nothing found for “logout”");
  // It is elsewhere.
  expect(search("login", "/src/other")).toContain("Search all projects and all time");
  expect(search("logout", "/src/other")).not.toContain("Search all projects");
});

test("the page is narrowed down by what there is", () => {
  const [filters] = [page({ report: known, root: "/src/other", project: "other", ask }, newPage("/src/other"), now)].flat(9 as 1);
  const { choices } = filters as unknown as { choices: { title: string; options: object; chosen: string }[] };
  // One agent leaves nothing to choose.
  expect(choices.map(({ title, chosen }) => [title, chosen])).toEqual([["Time", "30 days"], ["Project", "other"], ["Sort", "Most time"]]);
  expect(Object.keys(choices[0]!.options)).toContain("Choose dates…");
  expect(Object.keys(choices[1]!.options)).toEqual(["All", "other", "shop"]);
});

test("dates are asked for, and a day is chosen in the chart", async () => {
  const at = newPage("/src/shop");
  const see = () => [page({ report: known, root: "/src/shop", ask }, at, now)].flat(9 as 1) as any[];
  const block = (type: string) => see().find((one) => one?.type === type);
  const { points } = block("chart");
  expect(points).toHaveLength(30);
  expect(points[0].action).toBeUndefined();
  points.at(-1).action();
  expect(at).toMatchObject({ period: { from: new Date(2026, 11, 20).getTime() }, before: "30 days" });
  expect(text(see())).toContain("Total · Dec 20");
  block("buttons").buttons["← 30 days"]();
  expect(at.period).toBe("30 days");
  await block("filters").choices[0].options["Choose dates…"]();
  expect(text(see())).toContain('"chosen":"Dec 1 – Dec 14"');
});

test("a summary reads by itself", () => {
  const [task] = known.tasks.values();
  expect(summary(task!, known.entries, known.commits)).toBe(`#12  Fix the login
https://github.com/acme/shop/issues/12

When: Dec 20 (1 day)
Agents: 1 h 10
Me: about –
Cost: $4.20 at API prices

Commits:
- Fix the login`);
});

test("amounts read well", () => {
  expect([0, 20_000, 40 * MINUTE, 60 * MINUTE, 65 * MINUTE].map(lasting)).toEqual(["–", "< 1 min", "40 min", "1 h", "1 h 05"]);
  expect([0, 0.001, 4.2, 48.4, 1184].map(dollars)).toEqual(["–", "< $0.01", "$4.20", "$48", "$1,184"]);
});

test("tokens cost what the list says, more for long requests", () => {
  const cost = { input: 2, output: 10, cache_read: 0.2, cache_write: 2.5 };
  const tiers = [{ input: 4, output: 20, tier: { type: "context", size: 200_000 } }];
  const price = tableOf({ x: { models: { m: { cost: { ...cost, tiers } } } } }).x!.m!;
  const used = { ...tokens, input: 100_000, cache_read: 50_000, cache_write: 20_000, cache_write_hour: 10_000, output: 1000 };
  expect(costOf(price, used)).toBeCloseTo(0.2 + 0.01 + 0.025 + 0.04 + 0.01);
  expect(costOf(price, { ...used, input: 200_000 })).toBeCloseTo(0.8 + 0.2 + 0.04 + 0.08 + 0.02);
});
