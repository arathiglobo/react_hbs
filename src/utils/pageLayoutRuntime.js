// Customize Page — how a saved layout reaches the browser window.
//
// Margins, spacing, padding and hidden menus are plain CSS on the page itself.
// Page size and scale cannot be: Bootstrap's breakpoints, vh/vw units, modals
// mounted on <body> and every date picker that reads window.innerWidth all
// follow the real window, so a "375px" page would keep its desktop columns and
// just be squashed. So when a size or scale is chosen, the tab shows the same
// app inside one same-origin <iframe> of that size — breakpoints, popups and
// modals then behave as they do on a screen of that size.
//
//   host window   (components/customizePage/PageFrame.jsx) draws the frame and
//                 the Customize Page modal. No router, no pages, no API calls.
//   framed window runs the normal app. sessionStorage belongs to the tab, so
//                 the sign-in and search → booking hand-offs are shared.
//
// With the default size and scale there is no host and no frame at all.

import { getAuthToken, getUserName } from "./authSession";
import { needsFrame, normalizePageLayout } from "./pageLayout";

const HOST_KEY = "__hbsPageFrameHost";
const APP_KEY = "__hbsPageLayoutApp";
const CACHE_PREFIX = "pageLayout:";
const BLOCKED_KEY = "pageLayoutFrameBlocked";

// Never shown in the frame and never customized: the sign-in and public pages
// belong to nobody yet, and CC Avenue's payment page may refuse to open inside
// a frame, so the page that posts to it must own the whole tab.
const UNFRAMED_PATHS = new Set([
  "/",
  "/login",
  "/select-userrole",
  "/register",
  "/hotel-register",
  "/supplier-register",
  "/dmc-register",
  "/privacypolicy",
  "/contactdetails",
  "/aboutus",
  "/payment/ccavenue-redirect",
]);

export function isUnframedPath(pathname) {
  const path = String(pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
  return UNFRAMED_PATHS.has(path);
}

/** Every login lands on a page called …Dashboard, or …/dashboard. */
export const isDashboardPath = (pathname) => /dashboard\/?$/i.test(pathname || "");

export function isSignedIn() {
  const token = getAuthToken();
  return Boolean(token && token.trim() && token !== "null" && token !== "undefined");
}

// ── this browser's copy of a user's layout ──────────────────────────────
// The backend row is the record; this copy lets a page open in the right
// layout at once. One key per username, so two users of one browser never
// see each other's layout.

export function readCachedLayout(username) {
  try {
    const raw = username && localStorage.getItem(CACHE_PREFIX + username);
    return normalizePageLayout(raw ? JSON.parse(raw) : null);
  } catch (_) {
    return normalizePageLayout(null);
  }
}

export function writeCachedLayout(username, layout) {
  try {
    if (username) localStorage.setItem(CACHE_PREFIX + username, JSON.stringify(layout));
  } catch (_) {
    /* storage unavailable — the layout is read from the backend next time */
  }
}

// ── host ⇄ framed window ────────────────────────────────────────────────

/** The host's API when this window is our own page frame, else null. */
export function getFrameHost() {
  try {
    return window.parent !== window ? window.parent[HOST_KEY] || null : null;
  } catch (_) {
    return null; // embedded by another site
  }
}

export const isFrameBlocked = () => {
  try {
    return sessionStorage.getItem(BLOCKED_KEY) === "1";
  } catch (_) {
    return false;
  }
};

/** The server refused to be framed: stop trying in this tab. */
export function markFrameBlocked() {
  try {
    sessionStorage.setItem(BLOCKED_KEY, "1");
  } catch (_) {
    /* storage unavailable */
  }
}

/**
 * Whether this tab should open as the host. Reads storage, not React state:
 * the running app asks the same question before it reloads into the host, so
 * the two can never disagree and reload each other in a loop.
 */
export function shouldHostFrame(pathname) {
  return (
    window.parent === window &&
    isSignedIn() &&
    !isUnframedPath(pathname) &&
    !isFrameBlocked() &&
    needsFrame(readCachedLayout(getUserName()))
  );
}

export function exposeFrameHost(api) {
  window[HOST_KEY] = api;
  return () => {
    delete window[HOST_KEY];
  };
}

export function exposePageLayoutApp(api) {
  window[APP_KEY] = api;
  return () => {
    delete window[APP_KEY];
  };
}

export const getFramedApp = (frame) => {
  try {
    return frame?.contentWindow?.[APP_KEY] || null;
  } catch (_) {
    return null;
  }
};

// The tab owns the history, not the frame: a frame's own entries die when the
// tab is reloaded, which would leave Back doing nothing. So the framed router's
// pushes go to the tab's history while the frame only follows (replaceState),
// and Back / Forward reach the frame through followHostAddress().
const replaceOwnState = (state) =>
  History.prototype.replaceState.call(window.history, state, "", window.parent.location.href);

/** Runs in the framed window before the router starts. */
export function adoptFrameContext() {
  const host = window.parent;
  if (host.location.href === window.location.href) {
    // Router state the page was opened with (search → room list).
    replaceOwnState(host.history.state);
  } else {
    // The page sent itself elsewhere with window.location.
    host.history.replaceState(window.history.state, "", window.location.href);
  }
  ["pushState", "replaceState"].forEach((method) => {
    window.history[method] = (state, title, url) => {
      host.history[method](state, title, new URL(url ?? "", window.location.href).href);
      replaceOwnState(state);
    };
  });

  // Ordinary links and forms load in the tab, which then frames the new page.
  const base = document.createElement("base");
  base.target = "_top";
  document.head.prepend(base);

  // "Close this tab and go back to the opener" (room lists) is about the tab.
  window.close = () => host.close();
  try {
    Object.defineProperty(window, "opener", { configurable: true, get: () => host.opener });
  } catch (_) {
    /* the pages fall back to staying open when there is no opener */
  }
  // window.open(url, name) names the tab; the cab search passes the id of the
  // booking draft to the booking page that way.
  Object.defineProperty(window, "name", {
    configurable: true,
    get: () => host.name,
    set: (name) => {
      host.name = name;
    },
  });

  // Ctrl+P prints the tab, which is only the part of the frame on screen.
  // Print the page itself. (The browser's own Print menu cannot be redirected.)
  const printPage = (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "p") {
      e.preventDefault();
      window.print();
    }
  };
  window.addEventListener("keydown", printPage);

  // Pages that name their browser tab set the title of this document.
  const copyTitle = () => {
    host.document.title = document.title;
  };
  copyTitle();
  new MutationObserver(copyTitle).observe(document.head, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}

/** The tab went Back or Forward: show that page in the frame. */
export function followHostAddress() {
  replaceOwnState(window.parent.history.state);
  window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
}

/** Opens the framed page in the whole tab; address and router state are there already. */
export function leaveFrame() {
  window.parent.location.reload();
}

// ── sidebar open / closed ───────────────────────────────────────────────
// "auto" is the behaviour the sidebar always had: the « / ☰ buttons, remembered
// in localStorage for this browser. "shown" / "hidden" decide how it starts for
// this user; the buttons still work, but only until the next page load, and
// never touch the browser-wide flag another user may rely on.

const SIDEBAR_KEY = "sidebarCollapsed";
let sidebarMode = "auto";
let sidebarOverride = null;
const sidebarListeners = new Set();

export function readSidebarCollapsed() {
  if (sidebarMode === "auto") return localStorage.getItem(SIDEBAR_KEY) === "true";
  return sidebarOverride ?? sidebarMode === "hidden";
}

export function writeSidebarCollapsed(collapsed) {
  if (sidebarMode === "auto") localStorage.setItem(SIDEBAR_KEY, String(collapsed));
  else sidebarOverride = collapsed;
}

export function setSidebarMode(mode) {
  if (mode === sidebarMode) return;
  sidebarMode = mode;
  sidebarOverride = null;
  const collapsed = readSidebarCollapsed();
  sidebarListeners.forEach((listener) => listener(collapsed));
}

export function subscribeSidebarCollapsed(listener) {
  sidebarListeners.add(listener);
  return () => sidebarListeners.delete(listener);
}
