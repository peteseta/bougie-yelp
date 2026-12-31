import { LOCALE } from "@config";

const format = (options: Intl.DateTimeFormatOptions, timeZone: string) =>
  new Intl.DateTimeFormat(LOCALE.dates, { ...options, timeZone });

const long = format(
  { day: "numeric", month: "long", year: "numeric" },
  LOCALE.timeZone,
);
const month = format({ month: "long", year: "numeric" }, LOCALE.timeZone);
const calendar = format(
  { day: "numeric", month: "long", year: "numeric" },
  "UTC",
);
const calendarMonth = format({ month: "long", year: "numeric" }, "UTC");

/** 8 October 2026 */
export const formatLongDate = (date: Date) => long.format(date);
/** October 2026 */
export const formatMonth = (date: Date) => month.format(date);
/** For dates written without a time, such as 2025-10-01. */
export const formatCalendarDate = (date: Date) => calendar.format(date);
export const formatCalendarMonth = (date: Date) => calendarMonth.format(date);
