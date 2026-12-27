import { expect, test } from "bun:test";
import { between, called, daysOf } from "./period";

const now = new Date(2026, 11, 20, 12).getTime();
const day = (month: number, day: number, year = 2026) => new Date(year, month - 1, day).getTime();

test("times move with today", () => {
  expect(daysOf("Today", now)).toEqual({ from: day(12, 20), to: day(12, 20) });
  expect(daysOf("7 days", now)).toEqual({ from: day(12, 14), to: day(12, 20) });
  expect(daysOf("Last month", now)).toEqual({ from: day(11, 1), to: day(11, 30) });
  expect(daysOf("Last month", day(1, 15, 2027))).toEqual({ from: day(12, 1), to: day(12, 31) });
});

test("dates are typed as people write them", () => {
  expect(between("2026-12-01", "14.12.2026", now)).toEqual({ from: day(12, 1), to: day(12, 14) });
  // Without a year, the last there was.
  expect(between("12-24", "1.12.", now)).toEqual({ from: day(12, 24, 2025), to: day(12, 1) });
  expect(between("", undefined, now)).toBe("All time");
  expect(called(between(undefined, "2026-12-14", now))).toBe("Until Dec 14");
  for (const no of ["soon", "2026-02-30", "2026-13-01"]) expect(() => between(no, "", now)).toThrow("is no date");
  expect(() => between("2026-12-14", "2026-12-01", now)).toThrow("is after");
});
