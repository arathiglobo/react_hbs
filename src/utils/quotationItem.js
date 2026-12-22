/**
 * Turns the room(s) picked on a room list into the request the Quotation PDF
 * cart stores (POST /api/quotation-cart/items).
 *
 * Every figure is the one the room list shows: rates arrive in AED and are only
 * converted with the page's display currency, as formatPrice does. Nothing here
 * calls a supplier or works out a price.
 */
import { grnPolicyFromRate, isGrnDeadlinePassed } from "../components/grn/GrnPolicy";
import { hasImportantInfo } from "../components/roomlist/HotelImportantInfo";
import { describeCancellation } from "./cancellationSummary";
import { formatFlexibleDate } from "./dateUtils";
import { slotRateValue } from "./inhouseBookingData";
import {
  DEADLINE_TIME_EOD,
  formatResolvedDeadline,
  isResolvedDeadlinePassed,
  ratehawkPolicyLine,
  resolveDeadlineDate,
} from "./rateDeadline";
import {
  REFUND_NON_REFUNDABLE,
  REFUND_PARTIAL,
  chargeNowText,
  labelOfRate,
  refundLabelText,
  worstLabel,
} from "./refundLabel";
import {
  hidesSupplierNames,
  isAgentLogin,
  stripSupplierSuffix,
  supplierCodeForBlock,
  supplierDisplayName,
  withoutSupplierName,
} from "./supplierDisplay";

const IWTX = 12;
const RATEHAWK = 14;
const GRN = 20;

/** Longest supplier description kept: GRN's runs to dozens of lines. */
const MAX_DESCRIPTION = 900;

const round2 = (n) => Number(n.toFixed(2));

const num = (value) => {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** Supplier markup as plain text, one paragraph or bullet per line. */
export const plainText = (raw) => {
  if (raw == null) return "";
  return String(raw)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<\/?[a-z][^<>]*>/gi, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
};

const tidyLines = (lines) => [
  ...new Set(
    lines
      .map((line) => withoutSupplierName(plainText(line)))
      .filter(Boolean),
  ),
];

const shorten = (text, max) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const stop = cut.lastIndexOf(". ");
  return stop > max / 2 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
};

/**
 * AED price of every room slot, and the stay's total.
 *
 * Follows the booking page: one room uses the price on its card; with several
 * rooms a RateHawk rate covers all of them and a GRN rate key can cover more than
 * one, so such a price counts once and is split over the rooms it covers.
 */
export const pricesOf = (rates, apiId) => {
  if (rates.length === 1) {
    const rate = rates[0];
    const byRoomCount = num(rate.roomRateBasedOnRoomCount);
    const total = byRoomCount || num(rate.totalRate) || 0;
    const net = byRoomCount
      ? num(rate.roomRateBasedOnRoomCount_WithoutMarkup) ??
        (byRoomCount === num(rate.totalRate) ? num(rate.totalRateWithoutMarkup) : null)
      : num(rate.totalRateWithoutMarkup);
    return { total, net, perRoom: [total] };
  }
  const groups = new Map();
  rates.forEach((rate, slot) => {
    let key = `slot-${slot}`;
    if (Number(apiId) === RATEHAWK) key = "all";
    else if (Number(apiId) === GRN && rate.rateKey) key = `key-${rate.rateKey}`;
    if (groups.has(key)) groups.get(key).slots.push(slot);
    else {
      groups.set(key, {
        slots: [slot],
        total: num(slotRateValue(rate, slot, "totalRate")) || 0,
        net: num(slotRateValue(rate, slot, "totalRateWithoutMarkup")),
      });
    }
  });
  const perRoom = [];
  let total = 0;
  let net = 0;
  groups.forEach((group) => {
    total += group.total;
    net = net == null || group.net == null ? null : net + group.net;
    const cents = Math.round(group.total * 100);
    const share = Math.floor(cents / group.slots.length);
    group.slots.forEach((slot, i) => {
      const last = i === group.slots.length - 1;
      perRoom[slot] = (last ? cents - share * i : share) / 100;
    });
  });
  return { total, net, perRoom };
};

/** One entry per different rate: a rate that covers several rooms has one hotel charge. */
const distinctRates = (rates) => [...new Set(rates)];

const payableAtHotelOf = (rates, convert, currencyCode) =>
  distinctRates(rates)
    .filter((r) => r.payableAtHotelAmount != null || r.payableAtHotelDescription)
    .map((r) => {
      const code = String(r.payableAtHotelCurrency || "AED").toUpperCase();
      const amount = num(r.payableAtHotelAmount);
      // Like the room list: AED follows the display currency, a local charge stays as quoted.
      return {
        label: withoutSupplierName(plainText(r.payableAtHotelDescription)) || "Hotel charges",
        amount: amount == null ? null : code === "AED" ? convert(amount) : amount,
        currency: code === "AED" ? currencyCode : code,
      };
    });

/** The deadline sentence of the rate card, as text. */
export const deadlineText = (rate, { apiId, inhouseDeadline } = {}) => {
  if (Number(apiId) === GRN) {
    const p = grnPolicyFromRate(rate);
    if (p?.refundCategory === "NON_REFUNDABLE") return "Non-refundable: no free cancellation.";
    if (p?.refundCategory === "PARTIALLY_REFUNDABLE") {
      return p.policyText || "Cancellation charges apply now.";
    }
    if (!p?.freeCancellationUntil) return "";
    return isGrnDeadlinePassed(p)
      ? `The free-cancellation window has passed (${p.freeCancellationUntil}).`
      : `Free cancellation until ${p.freeCancellationUntil}.`;
  }
  const label = labelOfRate(rate);
  const judged = Boolean(rate?.refundTerms?.label);
  if (label === REFUND_NON_REFUNDABLE) return "Non-refundable: no free cancellation.";
  if (judged && label === REFUND_PARTIAL) {
    return `${chargeNowText(rate) || "Cancellation charges apply now"}.`;
  }
  if (judged && !rate.refundTerms.cutoff) return "Free cancellation.";
  const deadline = inhouseDeadline && !judged ? inhouseDeadline : resolveDeadlineDate(rate);
  const text = formatResolvedDeadline(deadline);
  if (!text) return "";
  return isResolvedDeadlinePassed(deadline)
    ? `The free-cancellation window has passed (${text}).`
    : `Free cancellation until ${text}.`;
};

const rowText = (row) => {
  const text = plainText(row?.policyText);
  if (!text) return "";
  const from = formatFlexibleDate(row?.fromDate);
  const to = formatFlexibleDate(row?.toDate);
  return from || to ? `${text} (Valid: ${from || "N/A"} - ${to || "N/A"})` : text;
};

/** The policy lines the "Cancellation Policies" pop-up shows for a rate, as text. */
export const policyLinesOf = (rate, context) => {
  const { apiId, hotel, price, nights, checkIn, formatPrice } = context;
  const supplier = Number(apiId);
  const own = rate?.cancellationPolicies || [];
  // The hotel's general rows would contradict a rate that cannot be refunded.
  const rows =
    own.length > 0 || labelOfRate(rate) === REFUND_NON_REFUNDABLE
      ? own
      : hotel?.cancellationPolicies || [];
  if (supplier === IWTX) {
    const summary = describeCancellation({
      terms: rate?.refundTerms,
      rows,
      price,
      nights,
      checkIn,
      formatPrice,
      timeLabel: DEADLINE_TIME_EOD,
    });
    if (summary) return tidyLines(summary.lines);
  }
  const lines = [deadlineText(rate, context)];
  if (supplier === GRN) {
    const p = grnPolicyFromRate(rate);
    // Its one-line "Free cancellation until …" is dated before the safety day.
    if (p?.policyText && !/^free cancellation until\b/i.test(p.policyText)) lines.push(p.policyText);
    (p?.rows || []).forEach((row) => lines.push(row?.policyText));
    if (p?.noShowFeeText) lines.push(`No-show fee: ${p.noShowFeeText}.`);
    if (p?.rows?.length || p?.freeCancellationUntil) {
      lines.push(
        `Policy dates and times are in ${p.policyTimezone}${p.policyTimezone === "IST" ? " (Indian Standard Time)" : ""}.`,
      );
    }
  } else if (supplier === RATEHAWK) {
    rows.forEach((row) => lines.push(ratehawkPolicyLine(row, formatPrice)));
  } else {
    rows.forEach((row) => lines.push(rowText(row)));
  }
  if (labelOfRate(rate) === REFUND_NON_REFUNDABLE && rows.length === 0) {
    lines.push("No refund will be given if this booking is cancelled. 100% cancellation charges apply.");
  }
  return tidyLines(lines);
};

const RATE_COMMENTS = [
  ["comments", "Comments"],
  ["mealplan", "Meal plan"],
  ["pax_comments", "Guest comments"],
  ["remarks", "Remarks"],
  ["MandatoryTax", "Mandatory tax"],
];

const notesOf = (hotel, rates, extraNotes) => {
  const notes = [];
  if (rates.some((r) => r.roomStatus === "On Request")) {
    notes.push("On request: the hotel must confirm this room before it can be booked.");
  }
  const info = hotel?.importantInfo;
  if (hasImportantInfo(info)) {
    (info.sections || []).forEach((s) =>
      (s?.lines || []).forEach((line) => notes.push(s.title ? `${s.title}: ${line}` : line)),
    );
    notes.push(...(info.notes || []));
  }
  distinctRates(rates).forEach((r) =>
    RATE_COMMENTS.forEach(([key, label]) => {
      const text = plainText(r.rateComments?.[key]);
      if (text) notes.push(`${label}: ${text}`);
    }),
  );
  return tidyLines([...notes, ...extraNotes]);
};

/** In-house policies of GET /api/hotels/{id}/policies that are not about cancelling. */
export const inhousePolicyNotes = (policyList) => {
  const policies = policyList?.policies;
  if (!policies) return [];
  const notes = [];
  (policies.amendmentPolicy || []).forEach((p) => {
    const text = rowText(p);
    if (text) notes.push(`Amendment policy: ${text}`);
  });
  (policies.childPolicy || []).forEach((p) => {
    const text = rowText(p);
    if (text) notes.push(`Child policy: ${text}`);
  });
  const extra = policies.additionalPolicy;
  [
    ["No-show fee", extra?.noShowFee, extra?.noShowFeeType],
    ["Early departure fee", extra?.earlyDepartureFee, extra?.earlyDepartureFeeType],
    ["Non-refundable fee", extra?.nonRefundableFee, extra?.nonRefundableFeeType],
  ].forEach(([label, amount, type]) => {
    if (amount != null && Number(amount) !== 0) {
      notes.push(`${label}: ${amount}${String(type || "").toUpperCase() === "PERCENT" ? "%" : ""}`);
    }
  });
  return notes;
};

export const termText = (term) =>
  typeof term === "string" ? term : term?.description || term?.policyText || term?.text || "";

const nightsBetween = (from, to) => {
  const nights = Math.round((new Date(to) - new Date(from)) / 86400000);
  return nights > 0 ? nights : 1;
};

/** The search card's "no photo" placeholder is not a photo of the hotel. */
const realImage = (url) => (/not-available/i.test(url || "") ? "" : url);

/** "2027-06-14[T…]" → "2027-06-14". */
const isoDay = (value) => String(value || "").slice(0, 10);

/**
 * @param rates      the picked rate of every room, in room order
 * @param hotel      the response block the rates belong to
 * @param apiId      that block's supplier id
 * @param payload    the search payload, aimed at that block
 * @param searchPayload the search as the page received it, to run it again
 * @param meta       hotel details handed over by the search card
 * @param currency   { code, factor } of the page
 * @param route      the room list's own path, to open it again
 * @param ageSeconds how long ago the page got its rates
 * @param inhouseDeadline / notes / terms  what the page loaded separately
 */
export const buildQuotationRequest = ({
  rates,
  hotel,
  apiId,
  payload,
  searchPayload = payload,
  meta,
  currency,
  route,
  ageSeconds = 0,
  inhouseDeadline = null,
  notes = [],
  terms = [],
}) => {
  const factor = Number(currency?.factor) > 0 ? Number(currency.factor) : 1;
  const code = currency?.code || "AED";
  const convert = (aed) => round2((Number(aed) || 0) * factor);
  const formatPrice = (aed) =>
    `${code} ${((Number(aed) || 0) * factor).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const checkIn = isoDay(payload.checkInDate);
  const checkOut = isoDay(payload.checkOutDate);
  const nights = nightsBetween(checkIn, checkOut);
  const { total, net, perRoom } = pricesOf(rates, apiId);
  const finalPrice = convert(total);

  // Staff only; the server drops these for every login that may not see cost.
  let cost = {};
  if (net > 0 && !isAgentLogin()) {
    const uplift = Number(rates[0]?._twentyFourHourMarkupApplied) || 0;
    const baseRate = convert(net);
    const supplement = uplift > 0 ? convert(total - total / (1 + uplift / 100)) : 0;
    cost = {
      baseRate,
      markup: round2(finalPrice - baseRate - supplement),
      charges: supplement > 0 ? [{ label: "24-hour check-in supplement", amount: supplement }] : [],
    };
  }

  const searchedRooms = payload.rooms || [];
  const rooms = rates.map((rate, i) => ({
    roomType: rate.roomCategory || rate.roomTypeDescription || "Room",
    description: plainText(rate.roomTypeDescription),
    mealPlan: rate.mealPlan || "",
    adults: Number(searchedRooms[i]?.adults) || 1,
    children: Number(searchedRooms[i]?.children) || 0,
    childAges: (searchedRooms[i]?.childAges || []).map(Number).filter(Number.isInteger),
    price: convert(perRoom[i]),
    refundLabel: refundLabelText(labelOfRate(rate)),
  }));

  const linesPerRoom = rates.map((rate, i) =>
    policyLinesOf(rate, {
      apiId,
      hotel,
      price: perRoom[i],
      nights,
      checkIn,
      formatPrice,
      inhouseDeadline,
    }),
  );
  const samePolicy = linesPerRoom.every(
    (lines) => JSON.stringify(lines) === JSON.stringify(linesPerRoom[0]),
  );
  const policyLines = samePolicy
    ? linesPerRoom[0]
    : linesPerRoom.flatMap((lines, i) => lines.map((line) => `Room ${i + 1}: ${line}`));

  const inclusions = distinctRates(rates).flatMap((r) => r.otherInclusions || []);
  const promotions = distinctRates(rates)
    .filter((r) => String(r.rateType || "").toLowerCase() === "special")
    .map((r) => r.contractLabel || "Special rate");

  return {
    details: {
      hotel: {
        name: stripSupplierSuffix(meta?.hotelName || hotel?.hotelName || "").trim() || "Hotel",
        id: String(payload.hotelCode || hotel?.hotelId || ""),
        apiId: Number(apiId) || null,
        address: plainText(meta?.address || hotel?.hotelAddress),
        city: hotel?.city || "",
        country: "",
        imageUrl: realImage(meta?.hotelImage) || realImage(hotel?.hotelImage) || "",
        starRating: num(meta?.starRating) || num(hotel?.starRating),
        description: shorten(plainText(hotel?.hotelDescription), MAX_DESCRIPTION),
        phone: meta?.phone || hotel?.hotelPhoneNumber || "",
        supplierName: hidesSupplierNames()
          ? null
          : supplierDisplayName(supplierCodeForBlock(hotel, apiId)) || null,
      },
      stay: {
        checkIn,
        checkOut,
        checkInTime: payload.checkInTime || "",
        checkOutTime: payload.checkOutTime || "",
        destination: payload.destinationLabel || "",
        nationality: payload.nationalityLabel || "",
      },
      rooms,
      price: {
        currency: code,
        ...cost,
        finalPrice,
        payableAtHotel: payableAtHotelOf(rates, convert, code),
      },
      policy: {
        label: refundLabelText(worstLabel(rates.map(labelOfRate))),
        lines: policyLines,
      },
      info: {
        promotions: tidyLines(promotions),
        inclusions: tidyLines(inclusions),
        notes: notesOf(hotel, rates, notes),
        terms: tidyLines(terms.map(termText)),
      },
      agentId: num(payload.agentId) || null,
    },
    search: {
      route,
      // A new visit must ask for new rates, and is not the rebooking of an old booking.
      payload: { ...searchPayload, supplierSessionId: null, parentBookingCode: null },
      meta: meta || {},
      currency: { code, factor },
    },
    ratesAgeSeconds: Math.max(0, Math.round(ageSeconds)),
  };
};
