import { grnBookedFreeUntil, grnBookedPolicyLines } from "./grnBookedPolicy";

const NO_SHOW =
  "No-show fee: 4 nights' rate — charged if the guest does not arrive for check-in, and also if the booking is cancelled on the check-in date.";
const IST_NOTE = "All dates and times are in IST (Indian Standard Time).";
const UAE_NOTE = "All dates and times are in UAE time (UTC+4).";
const SAVED = [
  "Fully refundable: free cancellation until 24 Dec 2026, 05:28 PM IST.",
  "From 24 Dec 2026, 05:29 PM IST until check-in (26 Dec 2026): 1 night's rate will be charged.",
  NO_SHOW,
  IST_NOTE,
];
const SHOWN = [
  "Fully refundable: free cancellation until 23 Dec 2026, 11:59 PM (UAE).",
  "From 24 Dec 2026 until check-in (26 Dec 2026): 1 night's rate will be charged.",
  NO_SHOW,
  UAE_NOTE,
];
const booking = { apiId: "GRN", bookingCode: "GLBGRN64", deadlineDate: "2026-12-23T00:00:00" };

test("saved policy is shown on the booking's Deadline Date", () => {
  expect(grnBookedPolicyLines(booking, SAVED)).toEqual(SHOWN);
  expect(
    grnBookedFreeUntil(booking, {
      freeCancellationUntil: "24 Dec 2026, 05:28 PM IST",
      cancellationPolicyLines: SAVED,
    }),
  ).toBe("23 Dec 2026, 11:59 PM (UAE)");
});

test("each room's own policy is reworded, a non-refundable room is not", () => {
  const nonRefundable =
    "Room 2 (Twin): Non-refundable rate: 100% of the booking amount is charged on cancellation, amendment or no-show.";
  const prefix = "Room 1 (Deluxe Room (1 King Bed)): ";
  expect(grnBookedPolicyLines(booking, [...SAVED.map((l) => prefix + l), nonRefundable])).toEqual([
    ...SHOWN.map((l) => prefix + l),
    nonRefundable,
  ]);
});

test("later windows are converted to UAE time and a zero-charge window is left out", () => {
  expect(
    grnBookedPolicyLines(booking, [
      SAVED[0],
      "From 20 Dec 2026, 12:00 AM IST to 24 Dec 2026, 05:29 PM IST: 0% of the booking amount will be charged.",
      "From 24 Dec 2026, 05:29 PM IST to 26 Dec 2026, 12:00 AM IST: 50% of the booking amount will be charged.",
      "From 26 Dec 2026, 12:00 AM IST until check-in (26 Dec 2026): 100% of the booking amount will be charged.",
      IST_NOTE,
    ]),
  ).toEqual([
    SHOWN[0],
    "From 24 Dec 2026 to 25 Dec 2026, 10:30 PM (UAE): 50% of the booking amount will be charged.",
    "From 25 Dec 2026, 10:30 PM (UAE) until check-in (26 Dec 2026): 100% of the booking amount will be charged.",
    UAE_NOTE,
  ]);
});

test("text stays as saved when it can't be aligned", () => {
  const room = { freeCancellationUntil: "24 Dec 2026, 05:28 PM IST", cancellationPolicyLines: SAVED };
  [
    { ...booking, deadlineDate: null },
    { ...booking, deadlineDate: "2026-12-25T00:00:00" },
    { ...booking, apiId: "ATHARVA_V2", bookingCode: "GLBAT1" },
  ].forEach((b) => {
    expect(grnBookedPolicyLines(b, SAVED)).toEqual(SAVED);
    expect(grnBookedFreeUntil(b, room)).toBe(room.freeCancellationUntil);
  });
  const unreadable = [SAVED[0], "From 2026/12/24 IST until check-in (26 Dec 2026): 1 night's rate will be charged."];
  expect(grnBookedPolicyLines(booking, unreadable)).toEqual(unreadable);
  expect(grnBookedPolicyLines(booking, null)).toEqual([]);
});
