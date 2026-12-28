/**
 * Calendar periods and rolling windows as concrete ranges.
 *
 * This file is kept identical in ha-legend-table and
 * ha-statistics-extended-graph, together with test/time-range.test.ts: a
 * legend and the graph it embeds have to agree on what "last month" is. Change
 * it in both repositories; scripts/check-shared.mjs compares them.
 *
 * It has no imports for that reason. All steps use the setters of `Date`, so
 * days keep their local midnight across a daylight saving change. Every range
 * is closed: it ends on the last millisecond it contains, like the ranges of
 * Home Assistant's date picker. The recorder rounds the end up to a whole day,
 * week or month, so an end at midnight would add the following one.
 */

export type CalendarPeriod = "hour" | "day" | "week" | "month" | "year";

export type RollingPeriod =
  | "last_60_minutes"
  | "last_24_hours"
  | "last_7_days"
  | "last_30_days"
  | "last_12_months";

export interface ClosedRange {
  start: Date;
  end: Date;
}

const HOUR = 60 * 60 * 1000;

const CALENDAR_PERIODS: readonly string[] = ["hour", "day", "week", "month", "year"];

export const isCalendarPeriod = (
  period: CalendarPeriod | RollingPeriod
): period is CalendarPeriod => CALENDAR_PERIODS.includes(period);

/**
 * Start of the running `minutes`. Subtracts instead of using the setters: they
 * read the clock, and in the hour that comes twice in autumn pick the first.
 */
export const floorToMinutes = (date: Date, minutes: number): Date =>
  new Date(
    date.getTime() -
      (date.getMinutes() % minutes) * 60_000 -
      date.getSeconds() * 1000 -
      date.getMilliseconds()
  );

/** Midnight, or the first moment of a day whose midnight the clock skips. */
const toMidnight = (date: Date): Date => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const addDays = (date: Date, days: number): Date => {
  const result = new Date(date);
  if (days === 0) {
    return result; // the setter would move the second 2 o'clock to the first
  }
  result.setDate(result.getDate() + days);
  return result;
};

/** Clamps to the last day of the target month: Jan 31 + 1 month is Feb 28/29. */
const addMonths = (date: Date, months: number): Date => {
  const result = new Date(date);
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const days = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(date.getDate(), days));
  return result;
};

/** Start of the unit `date` lies in. Weeks start on Monday, as in the recorder. */
const startOf = (period: CalendarPeriod, date: Date): Date => {
  if (period === "hour") {
    return floorToMinutes(date, 60);
  }
  const result = toMidnight(date);
  if (period === "week") {
    return toMidnight(addDays(result, -((result.getDay() + 6) % 7)));
  }
  if (period === "month") {
    result.setDate(1);
  } else if (period === "year") {
    result.setMonth(0, 1);
  }
  return toMidnight(result);
};

/** Moves the start of a unit by whole units. */
const shiftStart = (period: CalendarPeriod, start: Date, units: number): Date => {
  switch (period) {
    case "hour":
      return new Date(start.getTime() + units * HOUR);
    case "day":
      return toMidnight(addDays(start, units));
    case "week":
      return toMidnight(addDays(start, units * 7));
    case "month":
      return toMidnight(addMonths(start, units));
    case "year":
      return toMidnight(addMonths(start, units * 12));
  }
};

/** `count` whole units; the last one is `offset` units away from the current. */
export const calendarRange = (
  period: CalendarPeriod,
  now: Date,
  offset = 0,
  count = 1
): ClosedRange => {
  const last = shiftStart(period, startOf(period, now), offset);
  return {
    start: shiftStart(period, last, 1 - count),
    end: new Date(shiftStart(period, last, 1).getTime() - 1),
  };
};

/**
 * A window ending at `now`. `offset` moves it by one hour, day or month, not by
 * its own length. The caller rounds `now` to what it can show.
 */
export const rollingRange = (
  period: RollingPeriod,
  now: Date,
  offset = 0
): ClosedRange => {
  switch (period) {
    case "last_60_minutes": {
      const end = new Date(now.getTime() + offset * HOUR);
      return { start: new Date(end.getTime() - HOUR), end };
    }
    case "last_24_hours": {
      const end = addDays(now, offset);
      return { start: new Date(end.getTime() - 24 * HOUR), end };
    }
    case "last_7_days": {
      const end = addDays(now, offset);
      return { start: addDays(end, -7), end };
    }
    case "last_30_days": {
      const end = addDays(now, offset);
      return { start: addDays(end, -30), end };
    }
    case "last_12_months": {
      const end = addMonths(now, offset);
      return { start: addMonths(end, -12), end };
    }
  }
};

/** A configured end at local midnight means "up to", not the day that begins. */
export const closeEnd = (end: Date): Date =>
  end.getTime() === startOf("day", end).getTime() ? new Date(end.getTime() - 1) : end;

/**
 * A configured moment. `Date` reads a date without a time as midnight UTC; here
 * it is the local day, and as an end it includes all of that day.
 */
export const parseMoment = (text: string, edge: "start" | "end"): Date => {
  const day = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/u.exec(String(text));
  if (!day) {
    return new Date(text);
  }
  const [year, month, date] = day.slice(1).map(Number);
  const start = new Date(year, month - 1, date);
  if (start.getMonth() !== month - 1 || start.getDate() !== date) {
    return new Date(Number.NaN);
  }
  return edge === "start" ? start : calendarRange("day", start).end;
};
