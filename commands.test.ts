import { expect, test } from "bun:test";
import { currentTask, ofTask, ofToday } from "./commands";
import { report } from "./report";
import { Finder } from "./systems";

const MINUTE = 60_000;
const now = new Date(2026, 11, 20, 12).getTime();
const tokens = { model: "m", requests: 1, input: 1e6, cache_read: 0, cache_write: 0, cache_write_hour: 0, output: 0 };
const session = (key: string, root: string, ago: number, message: string, branch = "main") => {
  const began = now - ago * MINUTE;
  return {
    key,
    agent: "codex" as const,
    root,
    project: root.slice(5),
    title: `Session ${key}`,
    stretches: [{ began, ended: began + 30 * MINUTE, tokens: [tokens], branch }],
    commits: message ? [{ id: key, at: began + 31 * MINUTE, message, lines: 3, by_agent: true }] : [],
  };
};
const known = report(
  [
    session("a", "/src/shop", 26 * 60, "#12 Fix the login", "login"),
    session("b", "/src/shop", 120, "#14 Export as CSV"),
    session("c", "/src/api", 60, ""),
  ],
  { pause: 5 * MINUTE, finder: new Finder(), placeOf: (root) => ({ root }), priceOf: () => 4.2 },
);

test("the current task is that of the branch, or the last one worked on", () => {
  const idOf = (root: string, branch?: string) => currentTask(known, root, branch)?.id;
  expect(idOf("/src/shop", "login")).toBe("#12");
  expect(idOf("/src/shop", "main")).toBe("#14");
  expect(idOf("/src/shop", "something-new")).toBe("#14");
  expect(idOf("/src/api", "main")).toBeUndefined();
  const { message, copy } = ofTask(known, currentTask(known, "/src/shop", "login")!);
  expect(message).toBe("#12  Login: agents 30 min, $4.20");
  expect(copy).toContain("- Fix the login");
});

test("today has all projects, by task", () => {
  const { message, copy } = ofToday(known, now);
  expect(message).toBe("Today: agents 1 h, $8.40");
  expect(copy).toContain("- #14  Export as CSV (shop): agents 30 min, $4.20");
  expect(copy).toContain("- Session c (api): agents 30 min, $4.20");
  expect(copy).not.toContain("#12");
  expect(() => ofToday(known, now + 48 * 60 * MINUTE)).toThrow("No agent worked today yet");
});
