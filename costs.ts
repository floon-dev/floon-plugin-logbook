// What tokens cost is floon's to say: it sends it with each session it
// reads. Kept tokens without it, read before floon knew the prices or of
// sessions their agent has deleted since, are priced afterwards.

import type { AgentKind, WorkTokens } from "floon";
import type { Kept } from "./store";

/** Asks floon what `tokens` of `agent` cost, in millionths of a dollar. */
export type PriceTokens = (agent: AgentKind, tokens: WorkTokens[]) => Promise<(number | null)[]>;

/** Prices the kept tokens without a cost, with one question for each agent. Gives the sessions that changed. */
export async function fillCosts(sessions: Iterable<Kept>, price: PriceTokens): Promise<Kept[]> {
  const unpriced = new Map<AgentKind, { session: Kept; tokens: WorkTokens }[]>();
  for (const session of sessions) {
    for (const tokens of session.stretches.flatMap((stretch) => stretch.tokens)) {
      if (tokens.cost != null) continue;
      const of = unpriced.get(session.agent) ?? [];
      of.push({ session, tokens });
      unpriced.set(session.agent, of);
    }
  }
  const changed = new Set<Kept>();
  for (const [agent, of] of unpriced) {
    const costs = await price(agent, of.map(({ tokens }) => tokens));
    of.forEach(({ session, tokens }, index) => {
      const cost = costs[index];
      if (cost === null || cost === undefined) return;
      tokens.cost = cost;
      changed.add(session);
    });
  }
  return [...changed];
}

/** A cost floon sent, in dollars. */
export const dollarsOf = (tokens: WorkTokens): number | undefined =>
  tokens.cost == null ? undefined : tokens.cost / 1e6;
