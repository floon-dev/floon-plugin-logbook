// The time a page is about: one that moves with today, or dates.

import { date } from "./words";
import { dayOf, nextDay } from "./work";

/** Its first and last day, by their midnights. */
export interface Days {
  from: number;
  to: number;
}

const month = (today: number, back: number): number => {
  const day = new Date(today);
  return new Date(day.getFullYear(), day.getMonth() - back, 1).getTime();
};

/** Those to choose from, by what they are called. The first day of all is 0. */
const PERIODS = {
  Today: (today) => ({ from: today, to: today }),
  "7 days": (today) => ({ from: nextDay(today, -6), to: today }),
  "30 days": (today) => ({ from: nextDay(today, -29), to: today }),
  "This month": (today) => ({ from: month(today, 0), to: today }),
  "Last month": (today) => ({ from: month(today, 1), to: nextDay(month(today, 0), -1) }),
  "All time": (today) => ({ from: 0, to: today }),
} satisfies Record<string, (today: number) => Days>;

export type Named = keyof typeof PERIODS;
export type Period = Named | Days;
export const NAMED = Object.keys(PERIODS) as Named[];

export function daysOf(period: Period, now: number): Days {
  return typeof period === "string" ? PERIODS[period](dayOf(now)) : period;
}

/** `30 days`, `Dec 1 – Dec 14`. */
export function called(period: Period): string {
  if (typeof period === "string") return period;
  const { from, to } = period;
  if (from === to) return date(from);
  return from === 0 ? `Until ${date(to)}` : `${date(from)} – ${date(to)}`;
}

/** `2026-12-01`, as dates are typed. */
export function typed(day: number): string {
  const at = new Date(day);
  const two = (number: number) => String(number).padStart(2, "0");
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/** The day that was typed: `2026-12-01`, `1.12.2026`, or without the year for the last one there was. */
function dayTyped(text: string, now: number): number {
  const iso = /^(?:(\d{4})-)?(\d{1,2})-(\d{1,2})$/.exec(text);
  const dots = /^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/.exec(text);
  const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : dots ? [dots[3], dots[2], dots[1]] : [];
  const inYear = (year: number) => new Date(year, Number(month) - 1, Number(day));
  let at = inYear(year ? Number(year) : new Date(now).getFullYear());
  if (!year && at.getTime() > now) at = inYear(at.getFullYear() - 1);
  // February 30 would be in March.
  if (!month || at.getMonth() !== Number(month) - 1) throw new Error(`“${text}” is no date, such as ${typed(now)}`);
  return at.getTime();
}

/** The time between two dates as typed; without the first from the start, without the second until today. */
export function between(from: string | undefined, to: string | undefined, now: number): Period {
  const days = {
    from: from?.trim() ? dayTyped(from.trim(), now) : 0,
    to: to?.trim() ? dayTyped(to.trim(), now) : dayOf(now),
  };
  if (days.from > days.to) throw new Error(`${typed(days.from)} is after ${typed(days.to)}`);
  return days.from === 0 && days.to === dayOf(now) ? "All time" : days;
}

