export const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Kolkata";

/** UTC instant of local midnight "today" in the given IANA timezone. */
export function startOfTodayInTz(timeZone: string = APP_TIMEZONE, now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  const offsetMs = asUtc - Math.floor(now.getTime() / 1000) * 1000;
  const localMidnightAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"));
  return new Date(localMidnightAsUtc - offsetMs);
}

/** UTC instant of local midnight on the 1st of the current month in the given IANA timezone. */
export function startOfMonthInTz(timeZone: string = APP_TIMEZONE, now: Date = new Date()): Date {
  const day = Number(new Intl.DateTimeFormat("en-US", { timeZone, day: "numeric" }).format(now));
  const firstOfMonth = new Date(now.getTime() - (day - 1) * 24 * 3600 * 1000);
  return startOfTodayInTz(timeZone, firstOfMonth);
}
