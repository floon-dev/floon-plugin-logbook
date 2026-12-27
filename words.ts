// Times, days and money as one reads them.

import type { AgentKind } from "floon";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const AGENTS: Record<AgentKind, string> = {
  claude_code: "Claude Code",
  codex: "Codex",
  open_code: "OpenCode",
  antigravity: "Antigravity",
};

/** `6 h 40`, `12 min`. */
export function lasting(time: number): string {
  const minutes = Math.round(time / 60_000);
  if (minutes === 0) return time > 0 ? "< 1 min" : "–";
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}`;
}

/** `$48`, `$4.20`. */
export function dollars(amount: number): string {
  if (amount === 0) return "–";
  if (amount < 0.01) return "< $0.01";
  if (amount < 10) return `$${amount.toFixed(2)}`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

/** What something cost; tokens nobody knows the price of are not told as free. */
export function costing({ cost, tokens, unpriced }: { cost: number; tokens: number; unpriced: number }): string {
  if (unpriced > tokens / 2) return "?";
  return dollars(cost);
}

/** `Dec 14`, with the year where it is not this one. */
export function date(at: number, now = Date.now()): string {
  const day = new Date(at);
  const year = day.getFullYear() === new Date(now).getFullYear() ? "" : ` ${day.getFullYear()}`;
  return `${MONTHS[day.getMonth()]} ${day.getDate()}${year}`;
}

export const weekday = (at: number): string => WEEKDAYS[new Date(at).getDay()]!;

export function count(number: number, one: string, many = `${one}s`): string {
  return `${number.toLocaleString("en-US")} ${number === 1 ? one : many}`;
}
