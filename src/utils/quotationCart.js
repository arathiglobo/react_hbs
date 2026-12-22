/**
 * The logged-in user's Quotation PDF cart. The cart itself is kept by the server
 * (/api/quotation-cart), so it survives page changes, reloads and a new login, and
 * belongs to one login only. This file is the browser side: the badge count shared
 * by every mounted top bar and by the other open tabs, the calls, the downloads and
 * opening a room list for a quotation.
 */
import axiosInstance from "../components/AxiosInstance";
import { getUserName } from "./authSession";
import { inhousePolicyNotes } from "./quotationItem";

const ENDPOINT = "/api/quotation-cart";
const CHANNEL_NAME = "hbs-quotation-cart";
const STORAGE_KEY = "roomListPayload";
const ROOM_LIST_ROUTES = ["/room-list", "/room-list-24hr", "/religious-room-list", "/api-room-list"];
/** Building many PDFs with their photos takes longer than an ordinary call. */
const DOWNLOAD_TIMEOUT_MS = 180000;
// A background check must not end in "Session Expired" (see NotificationBell).
const BACKGROUND_REQUEST = { _retry: true };

// ───────────────────────────── badge count ─────────────────────────────

let state = { user: "", count: 0 };
const listeners = new Set();
let channel;

const publish = (count) => {
  const user = getUserName();
  if (state.user === user && state.count === count) return;
  state = { user, count };
  listeners.forEach((listener) => listener());
};

/** Zero until this login's own count is known: never the previous login's. */
export const quotationCount = () => (state.user === getUserName() ? state.count : 0);

export const refreshQuotationCount = async () => {
  if (!getUserName()) return;
  try {
    const { data } = await axiosInstance.get(`${ENDPOINT}/count`, BACKGROUND_REQUEST);
    publish(Number(data?.count) || 0);
  } catch {
    // Keep the last count; the cart itself reports its own errors.
  }
};

const getChannel = () => {
  if (channel === undefined) {
    try {
      channel = new window.BroadcastChannel(CHANNEL_NAME);
      // Another tab changed its cart. The message says whose; the count is asked
      // from the server, for this tab's own login.
      channel.onmessage = (event) => {
        if (event?.data?.user === getUserName()) refreshQuotationCount();
        listeners.forEach((listener) => listener("changed"));
      };
    } catch {
      channel = null;
    }
  }
  return channel;
};

export const subscribeToQuotationCart = (listener) => {
  getChannel();
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const changed = (count) => {
  publish(count);
  try {
    getChannel()?.postMessage({ user: getUserName() });
  } catch {
    // Other tabs catch up on their next page.
  }
};

// ─────────────────────────────── calls ────────────────────────────────

export const loadQuotationCart = async () => {
  const { data } = await axiosInstance.get(ENDPOINT);
  publish(data.count);
  return data;
};

/** → { item, duplicate, count } */
export const addToQuotation = async (request) => {
  const { data } = await axiosInstance.post(`${ENDPOINT}/items`, request);
  changed(Number(data.count) || 0);
  return data;
};

export const replaceQuotationItem = async (id, request) => {
  const { data } = await axiosInstance.put(`${ENDPOINT}/items/${id}`, request);
  changed(quotationCount());
  return data;
};

export const saveQuotationClient = async (id, client) => {
  const { data } = await axiosInstance.put(`${ENDPOINT}/items/${id}/client`, client);
  changed(quotationCount());
  return data;
};

export const removeQuotationItem = async (id, countAfter) => {
  await axiosInstance.delete(`${ENDPOINT}/items/${id}`);
  changed(countAfter);
};

export const clearQuotationCart = async () => {
  await axiosInstance.delete(ENDPOINT);
  changed(0);
};

/**
 * What to tell the user about a failed call. A failed download's body arrives as
 * a Blob, so its message has to be read out first.
 */
export const quotationErrorMessage = async (error, fallback) => {
  let data = error?.response?.data;
  if (typeof Blob !== "undefined" && data instanceof Blob) {
    try {
      data = JSON.parse(await data.text());
    } catch {
      data = null;
    }
  }
  if (typeof data?.message === "string" && data.message.trim()) return data.message.trim();
  if (!error?.response) return "The connection was interrupted. Please try again.";
  return fallback;
};

/**
 * What the room list shows of an in-house hotel beside its rates: policies and
 * terms. A quotation must not silently miss them, so a failed call is an error.
 */
export const inhouseQuotationExtras = async (hotelId) => {
  const [policies, terms] = await Promise.all([
    axiosInstance.get(`/api/hotels/${hotelId}/policies`),
    axiosInstance.get(`/api/hotels/${hotelId}/terms-and-conditions`),
  ]);
  return {
    cancellationPolicies: policies.data?.policies?.cancellationPolicy || [],
    notes: inhousePolicyNotes(policies.data),
    terms: Array.isArray(terms.data) ? terms.data : [],
  };
};

// ───────────────────────────── downloads ──────────────────────────────

const saveFile = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some browsers start reading the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

const download = (path, customerCopy) =>
  axiosInstance.get(`${ENDPOINT}${path}`, {
    params: { customerCopy },
    responseType: "blob",
    timeout: DOWNLOAD_TIMEOUT_MS,
  });

export const downloadQuotationPdf = async (item, customerCopy) => {
  const { data } = await download(`/items/${item.id}/pdf`, customerCopy);
  saveFile(data, item.fileName);
};

/** One ZIP with a PDF per hotel. Returns how many hotels could not be included. */
export const downloadQuotationZip = async (fileName, customerCopy) => {
  const { data, headers } = await download("/zip", customerCopy);
  saveFile(data, fileName);
  return Number(headers?.["x-quotation-skipped"]) || 0;
};

// ───────────────── room list opened for a quotation ───────────────────

/**
 * Opens a room list in a new tab, marked as opened to update a quotation. The new tab
 * gets a copy of this tab's sessionStorage as it opens, so the hand-over is
 * written, the tab opened, and this tab's own value put back.
 *
 * @param search { route, payload, meta, currency, refundPolicy }
 * @param target the quotation to update ({ id, reference })
 * @returns false when the browser blocked the new tab
 */
export const openRoomListForQuotation = (search, target) => {
  const route = ROOM_LIST_ROUTES.includes(search?.route) ? search.route : "/api-room-list";
  const { payload, meta, currency, refundPolicy } = search;
  const before = sessionStorage.getItem(STORAGE_KEY);
  const handOver = JSON.stringify({
    payload,
    meta,
    currency,
    refundPolicy,
    quotation: { itemId: target.id, reference: target.reference },
  });
  sessionStorage.setItem(STORAGE_KEY, handOver);
  const tab = window.open(route, "_blank");
  // Not at once: the browser may still be copying. Nor when another room list
  // was opened meanwhile, whose value this then is.
  setTimeout(() => {
    if (sessionStorage.getItem(STORAGE_KEY) !== handOver) return;
    if (before == null) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, before);
  }, 1000);
  return Boolean(tab);
};

const readHandOver = () => {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
};

/**
 * The quotation this room list was opened to update: { itemId, reference }, or null.
 * Only for the very search it was opened with, so a later search in the same tab
 * never replaces a quotation by accident.
 */
export const quotationPurpose = (payload) => {
  const { quotation, payload: stored } = readHandOver();
  if (!quotation || !payload) return null;
  return JSON.stringify(stored) === JSON.stringify(payload) ? quotation : null;
};

/** The room was chosen: from here on the page adds new quotations as usual. */
export const finishQuotationPurpose = () => {
  const { quotation, ...rest } = readHandOver();
  if (quotation) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(rest));
};
