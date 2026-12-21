/** Time zone helpers. Shops default to Bishkek (UTC+6, no daylight saving). */
export const DEFAULT_TZ = "Asia/Bishkek";

function parts(tz: string, date: Date) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return values as Record<string, string>;
}

/** Minutes the zone is ahead of UTC at that instant */
function offset(tz: string, date: Date) {
  const p = parts(tz, date);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - date.getTime()) / 60000);
}

/** ISO instant → value for <input type="datetime-local"> in the shop's zone */
export function toLocalInput(iso: string | null | undefined, tz = DEFAULT_TZ) {
  if (!iso) return "";
  const date = new Date(iso);
  const p = parts(tz, date);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** <input type="datetime-local"> value in the shop's zone → ISO instant */
export function fromLocalInput(local: string, tz = DEFAULT_TZ) {
  if (!local) return null;
  const [d, t] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [h, min] = t.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, day, h, min);
  // Two passes handle a zone whose offset differs on either side of the guess
  let ms = guess - offset(tz, new Date(guess)) * 60000;
  ms = guess - offset(tz, new Date(ms)) * 60000;
  return new Date(ms).toISOString();
}

export function dateTimeLabel(iso: string, tz = DEFAULT_TZ) {
  const p = parts(tz, new Date(iso));
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/**
 * Opening status from a Monday-first schedule of "HH:MM-HH:MM" ('' = closed).
 * A close time earlier than the open time runs past midnight.
 */
export function openStatus(schedule: string[] | undefined, tz = DEFAULT_TZ, now = new Date()) {
  if (!schedule || schedule.length !== 7) return null;
  const p = parts(tz, now);
  const day = WEEKDAYS.indexOf(p.weekday);
  const at = +p.hour * 60 + +p.minute;
  const today = schedule[day] ?? "";
  const yesterday = schedule[(day + 6) % 7] ?? "";
  const within = (range: string, overnightTail: boolean) => {
    if (!range) return false;
    const [open, close] = range.split("-").map(minutes);
    if (close > open) return !overnightTail && at >= open && at < close;
    return overnightTail ? at < close : at >= open;
  };
  const open = within(today, false) || within(yesterday, true);
  return { open, today, day };
}
