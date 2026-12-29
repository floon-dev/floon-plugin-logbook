// Times, days and money as one reads them.

import type { AgentKind } from "floon";
import { dayOf, nextDay } from "./work";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const AGENTS: Record<AgentKind, string> = {
  claude_code: "Claude Code",
  codex: "Codex",
  open_code: "OpenCode",
  antigravity: "Antigravity",
};

/** `6h 40m`, `12m`. */
export function lasting(time: number): string {
  const minutes = Math.round(time / 60_000);
  if (minutes === 0) return time > 0 ? "< 1m" : "–";
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** `$1,048.30`: to the cent, so that amounts below each other line up. */
export function dollars(amount: number): string {
  if (amount === 0) return "–";
  if (amount < 0.01) return "< $0.01";
  return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** What something cost; tokens nobody knows the price of are not told as free. */
export function costing({ cost, tokens, unpriced }: { cost: number; tokens: number; unpriced: number }): string {
  if (unpriced > tokens / 2) return "?";
  return dollars(cost);
}

/** `14 Dec`, with the year where it is not this one. */
export function date(at: number, now = Date.now()): string {
  const day = new Date(at);
  const year = day.getFullYear() === new Date(now).getFullYear() ? "" : ` ${day.getFullYear()}`;
  return `${day.getDate()} ${MONTHS[day.getMonth()]}${year}`;
}

/** `Today`, `Yesterday`, `14 Dec`. */
export function lately(at: number, now: number): string {
  if (dayOf(at) === dayOf(now)) return "Today";
  return dayOf(at) === nextDay(dayOf(now), -1) ? "Yesterday" : date(at, now);
}

/** `14 Dec`, `14 – 20 Dec`, `28 Nov – 3 Dec`. */
export function dates(from: number, to: number, now = Date.now()): string {
  const [first, last] = [new Date(from), new Date(to)];
  if (first.toDateString() === last.toDateString()) return date(to, now);
  const together = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
  return `${together ? first.getDate() : date(from, now)} – ${date(to, now)}`;
}

/** `Mon 14`. */
export function weekday(at: number): string {
  const day = new Date(at);
  return `${WEEKDAYS[day.getDay()]} ${day.getDate()}`;
}

export function count(number: number, one: string, many = `${one}s`): string {
  return `${number.toLocaleString("en-US")} ${number === 1 ? one : many}`;
}
