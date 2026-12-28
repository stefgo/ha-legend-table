/**
 * Resolves `timespan` + `aggregation` into the concrete `{start, end, period}`
 * the recorder query needs.
 *
 * `mode: energy` is not resolved here — its range comes from the dashboard's
 * energy date picker (see `energy-collection.ts`) and is only turned into a
 * period by `periodFor()`.
 *
 * Date arithmetic is done with plain `Date` methods rather than a date library:
 * the handful of operations needed here are not worth the bundle weight, and
 * local-time semantics (start of day/week/month in the user's timezone) is
 * exactly what the built-in setters give us.
 */

import type {
  AggregationPeriod,
  AggregationSetting,
  TimespanConfig,
} from "../config/types";
import {
  calendarRange,
  closeEnd,
  floorToMinutes,
  isCalendarPeriod,
  parseMoment,
  rollingRange,
} from "../shared/time-range";
import type { RollingPeriod } from "../shared/time-range";

export interface ResolvedTimespan {
  start: Date;
  end: Date;
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Rolling windows end at the last moment the recorder has compiled values for:
 * five minutes for `last_60_minutes`, the full hour for the longer ones. A
 * window of 24 hours then holds 24 finished hours rather than 23.
 */
function lastCompiled(period: RollingPeriod, now: Date): Date {
  switch (period) {
    case "last_60_minutes":
      return floorToMinutes(now, 5);
    case "last_24_hours":
    case "last_7_days":
    case "last_30_days":
      return floorToMinutes(now, 60);
    case "last_12_months":
      return calendarRange("day", now).start;
  }
}

function resolveRelative(config: TimespanConfig, now: Date): ResolvedTimespan {
  const period = config.period ?? "day";
  const offset = typeof config.offset === "number" ? config.offset : 0;
  const count = Number.isInteger(config.count) && config.count! >= 1 ? config.count! : 1;

  return isCalendarPeriod(period)
    ? calendarRange(period, now, offset, count)
    : rollingRange(period, lastCompiled(period, now), offset);
}

/** Resolves a `fixed` timespan, defaulting to today when unparseable */
function resolveFixed(config: TimespanConfig, now: Date): ResolvedTimespan {
  const parsed = config.start ? parseMoment(config.start, "start") : undefined;
  const start =
    parsed && !Number.isNaN(parsed.getTime()) ? parsed : calendarRange("day", now).start;

  const parsedEnd = config.end ? parseMoment(config.end, "end") : undefined;
  const end =
    parsedEnd && !Number.isNaN(parsedEnd.getTime())
      ? closeEnd(parsedEnd)
      : calendarRange("day", start).end;

  return { start, end };
}

/**
 * Resolves `relative` and `fixed` timespans. Returns `undefined` for
 * `mode: energy`, whose range is supplied by the energy collection instead.
 */
export function resolveTimespan(
  config: TimespanConfig | undefined,
  now: Date = new Date()
): ResolvedTimespan | undefined {
  const mode = config?.mode ?? "energy";
  if (mode === "energy") {
    return undefined;
  }
  return mode === "fixed" ? resolveFixed(config ?? {}, now) : resolveRelative(config ?? {}, now);
}

const isMidnight = (date: Date): boolean =>
  date.getTime() === calendarRange("day", date).start.getTime();

/** Ranges are closed, so the last millisecond of an hour counts as its end. */
const isFullHour = (date: Date): boolean => {
  const next = new Date(date.getTime() + 1);
  return next.getTime() - floorToMinutes(next, 60).getTime() <= 1;
};

/** `last` is a moment inside the last day, so an end at midnight works as well. */
const isWholeMonths = (start: Date, last: Date): boolean =>
  start.getTime() === calendarRange("month", start).start.getTime() &&
  calendarRange("day", last).end.getTime() === calendarRange("month", last).end.getTime();

/**
 * The automatic bucket size. For ranges of whole days it is Home Assistant's
 * own rule, so the legend buckets the way a neighbouring energy card does -
 * `min`/`max`/`avg` are values per bucket.
 *
 * The recorder answers with whole buckets only: those that began before the
 * range are rounded in, and the running one is missing until it has ended. A
 * range that begins or has ended during the day is therefore asked for in hours,
 * up to 35 days. One of up to two hours is asked for in five minutes if it has
 * only just ended, or has not yet, or if it is recent and does not consist of
 * full hours. Older five minutes may have been purged.
 */
function autoPeriod(range: ResolvedTimespan, now: Date): AggregationPeriod {
  const { start } = range;
  const last = new Date(range.end.getTime() - 1);
  const days = (last.getTime() - start.getTime()) / DAY;

  if (days > 35) {
    return isWholeMonths(start, last) ? "month" : "day";
  }
  if (days > 2) {
    // An end written as 23:59 means the whole day as well.
    const endsWithDay =
      range.end.getTime() > now.getTime() ||
      last.getTime() >= calendarRange("day", last).end.getTime() - MINUTE;
    return isMidnight(start) && endsWithDay ? "day" : "hour";
  }
  if (days * DAY > 2 * HOUR) {
    return "hour";
  }
  const age = now.getTime() - last.getTime();
  const fullHours = isFullHour(start) && isFullHour(new Date(last.getTime() + 1));
  return age <= HOUR || (age <= DAY && !fullHours) ? "5minute" : "hour";
}

/** Nominal length of one bucket, used to compare period granularities */
const PERIOD_LENGTH: Record<AggregationPeriod, number> = {
  "5minute": 5 * MINUTE,
  hour: HOUR,
  day: DAY,
  week: 7 * DAY,
  month: 28 * DAY,
};

const PERIODS_FINE_TO_COARSE: AggregationPeriod[] = ["5minute", "hour", "day", "week", "month"];

/**
 * Bucket size for a range, whether configured or selected in a linked chart.
 *
 * A configured period longer than the range would be answered with all of that
 * period - `month` over today with the whole month. It is therefore capped at
 * the longest one that fits, while a finer one is kept: it decides what
 * `min`/`max`/`avg` mean.
 */
export function periodFor(
  setting: AggregationSetting | undefined,
  range: ResolvedTimespan,
  now: Date = new Date()
): AggregationPeriod {
  const wanted = !setting || setting === "auto" ? autoPeriod(range, now) : setting;
  // Ranges are closed, so a full hour is one millisecond short of its length;
  // the hour of a daylight saving change must not cost a day its bucket.
  const span = range.end.getTime() - range.start.getTime() + 1;
  const fits = (period: AggregationPeriod): boolean =>
    PERIOD_LENGTH[period] <= span + (period === "5minute" || period === "hour" ? 0 : HOUR);
  const fitting = [...PERIODS_FINE_TO_COARSE].reverse().find(fits) ?? "5minute";
  return PERIOD_LENGTH[wanted] <= PERIOD_LENGTH[fitting] ? wanted : fitting;
}
