import { expect, test } from "bun:test";
import type { WorkTokens } from "floon";
import { dollarsOf, fillCosts } from "./costs";
import type { Kept } from "./store";

const tokens = (model: string, cost?: number): WorkTokens => ({
  model,
  requests: 1,
  input: 1000,
  cache_read: 0,
  cache_write: 0,
  cache_write_hour: 0,
  output: 0,
  ...(cost !== undefined && { cost }),
});
const kept = (key: string, agent: Kept["agent"], ...used: WorkTokens[]): Kept => ({
  key,
  agent,
  root: "/src/shop",
  project: "shop",
  title: key,
  format: 1,
  updated: 0,
  size: 0,
  read: 0,
  commits: [],
  stretches: [{ began: 0, ended: 1, tokens: used }],
});

test("kept tokens without a cost are priced, one question for each agent", async () => {
  const a = kept("a", "codex", tokens("gpt-6", 7), tokens("gpt-6"));
  const b = kept("b", "codex", tokens("gpt-0"));
  const c = kept("c", "claude_code", tokens("claude-opus-5-6", 3));
  const asked: string[] = [];
  const changed = await fillCosts([a, b, c], async (agent, of) => {
    asked.push(`${agent}: ${of.map(({ model }) => model).join(", ")}`);
    return of.map(({ model }) => (model === "gpt-6" ? 5000 : null));
  });
  // What has a cost is not asked about; what has no price stays without.
  expect(asked).toEqual(["codex: gpt-6, gpt-0"]);
  expect(changed).toEqual([a]);
  expect(a.stretches[0]!.tokens.map(dollarsOf)).toEqual([0.000007, 0.005]);
  expect(dollarsOf(b.stretches[0]!.tokens[0]!)).toBeUndefined();
});
