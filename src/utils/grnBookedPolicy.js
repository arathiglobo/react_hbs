/**
 * GRN cancellation policy as Booking Details shows it.
 *
 * A GRN booking saves the policy exactly as GRN sent it: GRN's own cut-off, in
 * IST. Its Deadline Date is one safety day earlier, on the UAE clock, and that
 * is the date the refund follows. Shown side by side the two disagreed, so the
 * saved lines are reworded here to the booking's Deadline Date:
 *
 *   "Fully refundable: free cancellation until 24 Dec 2026, 05:28 PM IST."
 *     → "Fully refundable: free cancellation until 23 Dec 2026, 11:59 PM (UAE)."
 *   "From 24 Dec 2026, 05:29 PM IST until check-in (26 Dec 2026): …"
 *     → "From 24 Dec 2026 until check-in (26 Dec 2026): …"
 *
 * Later charge windows keep their own moment, converted from IST to UAE time.
 * Display only: the saved booking keeps GRN's original text. Anything that
 * can't be reworded in full is returned exactly as saved, never half changed.
 */

const DEADLINE_TIME = "11:59 PM (UAE)";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 24 * 60 * 60 * 1000;
/** IST is UTC+5:30 and the UAE is UTC+4, with no daylight saving in either. */
const IST_AHEAD_OF_UAE_MS = 90 * 60 * 1000;

const STAMP = "\\d{1,2} [A-Z][a-z]{2} \\d{4}, \\d{2}:\\d{2} (?:AM|PM) IST";
const FREE_LINE = new RegExp(`^Fully refundable: free cancellation until (${STAMP})\\.$`);
const WINDOW_LINE = new RegExp(`^From (${STAMP})(?: to (${STAMP})|( until check-in .*?| onwards)): (.+)$`);
const TIMEZONE_LINE = /^All dates and times are in IST\b/;
/** "Room 2 (Deluxe (1 King Bed)): " in front of a line when each room has its own policy. */
const ROOM_LINE =
  /^(Room \d+\b.*?: )((?:Fully refundable|Partially refundable|Non-refundable|No cancellation policy|No-show fee|All dates and times|From \d).*)$/;
const NO_CHARGE = /^(?:0(?:\.0+)?%|[A-Z]{3} 0(?:\.0+)?\b|0 nights)/;

const pad2 = (n) => String(n).padStart(2, "0");

/** Clock times are held as UTC milliseconds so the browser's timezone never moves them. */
const parseStamp = (text) => {
  const m = String(text || "").match(/^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4}), (\d{2}):(\d{2}) (AM|PM) IST$/);
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  if (month < 0) return null;
  const hour = (Number(m[4]) % 12) + (m[6] === "PM" ? 12 : 0);
  return Date.UTC(Number(m[3]), month, Number(m[1]), hour, Number(m[5]));
};

const dayOf = (ms) => Math.floor(ms / DAY_MS) * DAY_MS;

const dayText = (ms) => {
  const d = new Date(ms);
  return `${pad2(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

const istToUaeText = (stamp) => {
  const ms = parseStamp(stamp) - IST_AHEAD_OF_UAE_MS;
  const d = new Date(ms);
  const h = d.getUTCHours();
  return `${dayText(ms)}, ${pad2(h % 12 || 12)}:${pad2(d.getUTCMinutes())} ${h < 12 ? "AM" : "PM"} (UAE)`;
};

/** The booking's Deadline Date day, or null. */
const deadlineDay = (deadlineDate) => {
  const m = String(deadlineDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

/** True for a GRN booking. The detail response names the supplier in apiId. */
export const isGrnBooking = (booking) =>
  ["GRN", "20"].includes(String(booking?.apiId ?? "").trim().toUpperCase()) ||
  /^GLBGRN/i.test(String(booking?.bookingCode ?? ""));

/** One policy's lines (no room prefix) reworded, or null when they must stay as saved. */
const rewordPolicy = (lines, deadline) => {
  const free = lines.map((l) => l.match(FREE_LINE)).find(Boolean);
  const freeUntil = free ? parseStamp(free[1]) : null;
  // Never promise a later day than GRN gave.
  if (freeUntil == null || dayOf(freeUntil) < deadline) return null;

  const chargesFrom = deadline + DAY_MS;
  let firstCharge = null;
  for (const line of lines) {
    if (!line.startsWith("From ")) continue;
    const w = line.match(WINDOW_LINE);
    const start = w ? parseStamp(w[1]) : null;
    if (start == null || (w[2] && parseStamp(w[2]) == null)) return null;
    if (!NO_CHARGE.test(w[4]) && (firstCharge == null || start < firstCharge)) firstCharge = start;
  }
  if (firstCharge != null && dayOf(firstCharge) < chargesFrom) return null;

  const out = [];
  for (const line of lines) {
    const w = line.match(WINDOW_LINE);
    if (FREE_LINE.test(line)) {
      out.push(`Fully refundable: free cancellation until ${dayText(deadline)}, ${DEADLINE_TIME}.`);
    } else if (w) {
      // A window without a charge is part of the free period stated above.
      if (NO_CHARGE.test(w[4])) continue;
      const from = parseStamp(w[1]) === firstCharge ? dayText(chargesFrom) : istToUaeText(w[1]);
      out.push(`From ${from}${w[2] ? ` to ${istToUaeText(w[2])}` : w[3]}: ${w[4]}`);
    } else if (TIMEZONE_LINE.test(line)) {
      out.push("All dates and times are in UAE time (UTC+4).");
    } else {
      out.push(line);
    }
  }
  return out;
};

/**
 * The booking's saved policy lines, reworded to its Deadline Date. Each room's
 * own policy ("Room 2 (…): …") is reworded separately. Lines of other
 * suppliers, and of a booking without a deadline, are returned as saved.
 */
export const grnBookedPolicyLines = (booking, savedLines) => {
  const lines = Array.isArray(savedLines) ? savedLines : [];
  const deadline = isGrnBooking(booking) ? deadlineDay(booking.deadlineDate) : null;
  if (deadline == null) return lines;

  const groups = new Map();
  lines.forEach((line) => {
    const m = String(line ?? "").match(ROOM_LINE);
    const prefix = m ? m[1] : "";
    if (!groups.has(prefix)) groups.set(prefix, []);
    groups.get(prefix).push(m ? m[2] : String(line ?? ""));
  });
  return [...groups].flatMap(([prefix, own]) =>
    (rewordPolicy(own, deadline) || own).map((line) => prefix + line),
  );
};

/** A room's saved "free cancellation until" text, on the same date as its lines above. */
export const grnBookedFreeUntil = (booking, room) => {
  const saved = room?.freeCancellationUntil || "";
  const deadline = isGrnBooking(booking) ? deadlineDay(booking.deadlineDate) : null;
  const freeUntil = parseStamp(saved);
  if (deadline == null || freeUntil == null || dayOf(freeUntil) < deadline) return saved;
  const lines = Array.isArray(room.cancellationPolicyLines) ? room.cancellationPolicyLines : [];
  if (lines.length > 0 && !rewordPolicy(lines.map(String), deadline)) return saved;
  return `${dayText(deadline)}, ${DEADLINE_TIME}`;
};
