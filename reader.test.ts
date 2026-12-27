import { afterEach, expect, mock, setSystemTime, spyOn, test } from "bun:test";
import type { Store } from "./store";
import { MINUTE } from "./work";

const session = { agent: "claude", id: "one", title: "One", updated: 1, size: 1 };
let broken = true;
let asked = 0;

mock.module("floon", () => ({
  floon: {
    now: async (event: string) =>
      event === "agent.sessions"
        ? { sessions: { projects: { p: [session] } } }
        : { workspace: { projects: [{ id: "p", name: "Shop", root: "/shop" }] } },
    call: async () => {
      asked += 1;
      if (broken) throw new Error("busy");
      return { commits: [], stretches: [] };
    },
  },
}));
mock.module("./places", () => ({ locate: async () => {} }));

afterEach(() => setSystemTime());

test("a session that could not be read is tried again later, also unchanged", async () => {
  const { Reader } = await import("./reader");
  const said = spyOn(console, "error").mockImplementation(() => {});
  const sessions = new Map();
  const store = { sessions, save: async (kept: { key: string }) => void sessions.set(kept.key, kept) };
  const reader = new Reader(store as unknown as Store, () => [], () => {});
  const began = Date.now();
  const readAt = async (minute: number) => {
    setSystemTime(began + minute * MINUTE);
    await reader.read();
  };

  await readAt(0);
  broken = false;
  await readAt(30);
  expect([asked, sessions.size]).toEqual([1, 0]);
  await readAt(61);
  expect([asked, sessions.size]).toEqual([2, 1]);
  said.mockRestore();
});
