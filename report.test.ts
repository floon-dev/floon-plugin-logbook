import { expect, test } from "bun:test";
import type { WorkCommit } from "floon";
import { report } from "./report";
import { Finder } from "./systems";
import { type Session, type Stretch, dayOf, groupBy, sum } from "./work";

const MINUTE = 60_000;
/** Ten in the morning. */
const TEN = new Date(2026, 11, 14, 10).getTime();
const at = (minute: number) => TEN + minute * MINUTE;

const did = (from: number, to: number, more: Partial<Stretch> = {}): Stretch => ({
  began: at(from),
  ended: at(to),
  // A dollar a minute.
  tokens: [{ model: "m", requests: 1, input: (to - from) * 1000, cache_read: 0, cache_write: 0, cache_write_hour: 0, output: 0, cost: (to - from) * 1e6 }],
  ...more,
});
const commit = (minute: number, message: string, more: Partial<WorkCommit> = {}): WorkCommit => ({
  id: message,
  at: at(minute),
  message,
  lines: 8,
  by_agent: true,
  ...more,
});
const session = (key: string, stretches: Stretch[], commits: WorkCommit[] = []): Session => ({
  key,
  agent: "codex",
  root: "/src/shop",
  project: "shop",
  title: key,
  stretches,
  commits,
});

/** Minutes of the agents and the user, and dollars, by task. */
function counted(...sessions: Session[]) {
  const { entries, tasks, commits } = report(sessions, {
    pause: 5 * MINUTE,
    finder: new Finder(),
    placeOf: (root) => ({ root }),
  });
  const round = (time: number) => Math.round((time / MINUTE) * 10) / 10;
  const by = groupBy(entries, ({ task }) => task ?? "none");
  const all = Object.fromEntries(
    [...by].map(([task, of]) => {
      const { agents, own, cost } = sum(of);
      return [task, [round(agents), round(own), Math.round(cost * 10) / 10]];
    }),
  );
  return { all, tasks, entries, commits };
}

test("work belongs to the commit after it", () => {
  const { all, commits } = counted(
    session("a", [did(0, 20), did(22, 40), did(100, 110), did(112, 120)], [commit(40, "AB-1 One"), commit(110, "AB-2 Two")]),
  );
  // Two minutes of reading, but not the hour away.
  expect(all).toEqual({ "key:AB-1": [38, 2, 38], "key:AB-2": [10, 0, 10], none: [8, 2, 8] });
  expect(commits.map(({ agents }) => agents / MINUTE)).toEqual([38, 10]);
});

test("commits made in one go share the work by what they changed", () => {
  const { all } = counted(
    session("a", [did(0, 30), did(30, 31)], [commit(30, "AB-1 One", { lines: 80 }), commit(31, "AB-2 Two", { lines: 8 })]),
  );
  // As 9 to 3.
  expect(all).toEqual({ "key:AB-1": [23.3, 0, 23.3], "key:AB-2": [7.8, 0, 7.8] });
});

test("a commit by hand is of the session that worked last", () => {
  const byHand = commit(50, "AB-1 One", { by_agent: false });
  const { all } = counted(session("a", [did(0, 10), did(60, 70)], [byHand]), session("b", [did(20, 40)], [byHand]));
  expect(all).toEqual({ "key:AB-1": [20, 0, 20], none: [20, 0, 20] });
  // Another session's agent made it: not this one's.
  const made = commit(50, "AB-1 One");
  const other = counted(session("a", [did(0, 45)], [byHand]), session("b", [did(20, 40)], [made]));
  expect(other.all["key:AB-1"]).toEqual([20, 0, 20]);
});

test("the user's time counts once while agents work side by side", () => {
  const { all } = counted(session("a", [did(0, 10), did(14, 20)]), session("b", [did(0, 11), did(13, 20)]));
  expect(all.none![1]).toBe(3);
});

test("a branch is a task, or that of the one id on it", () => {
  const on = (branch: string) => ({ branch });
  const own = counted(session("a", [did(0, 10, on("feature/discount-codes")), did(20, 30, on("main"))]));
  expect(own.all).toEqual({ "branch:/src/shop feature/discount-codes": [10, 0, 10], none: [10, 0, 10] });

  const { all, tasks } = counted(
    session("a", [did(0, 10, on("login")), did(20, 30, on("login"))], [commit(10, "AB-1 Form"), commit(30, "More")]),
  );
  expect(all).toEqual({ "key:AB-1": [20, 0, 20] });
  expect(tasks.get("key:AB-1")?.title).toBe("Login");

  const several = [commit(10, "AB-1 Form"), commit(30, "AB-2 List"), commit(50, "More")];
  const mixed = counted(session("a", [did(0, 10, on("next-ui")), did(20, 30, on("next-ui")), did(40, 50, on("next-ui"))], several));
  expect(mixed.all).toEqual({ "key:AB-1": [10, 0, 10], "key:AB-2": [10, 0, 10], none: [10, 0, 10] });
});

test("a link in a prompt names the task until the next commit", () => {
  const addresses = ["app.clickup.com/t/86abc1234"];
  const { all } = counted(session("a", [did(0, 10, { addresses }), did(12, 20), did(30, 40)], [commit(20, "Login")]));
  expect(all).toEqual({ "clickup:86abc1234": [18, 2, 18], none: [10, 0, 10] });
});

test("the largest commit says what a task was about", () => {
  const { tasks } = counted(
    session("a", [did(0, 10), did(20, 30)], [commit(10, "AB-1 Tidy"), commit(30, "AB-1 New list", { lines: 90 })]),
  );
  expect(tasks.get("key:AB-1")?.title).toBe("New list");
});

test("work over midnight is of both days", () => {
  const { entries } = counted(session("a", [did(13 * 60, 15 * 60)]));
  expect(entries.map(({ day, agents, cost }) => [day, agents / MINUTE, cost])).toEqual([
    [dayOf(TEN), 60, 60],
    [dayOf(at(15 * 60)), 60, 60],
  ]);
});
