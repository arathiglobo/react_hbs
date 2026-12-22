import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import { Button } from "react-bootstrap";
import { toast } from "react-hot-toast";
import { FaSlidersH } from "react-icons/fa";
import axiosInstance from "../AxiosInstance";
import CustomizePageModal from "./CustomizePageModal";
import { getUserName } from "../../utils/authSession";
import {
  DEFAULT_PAGE_LAYOUT,
  applyLayoutToDocument,
  needsFrame,
  normalizePageLayout,
} from "../../utils/pageLayout";
import {
  exposePageLayoutApp,
  followHostAddress,
  getFrameHost,
  isDashboardPath,
  isFrameBlocked,
  isSignedIn,
  isUnframedPath,
  leaveFrame,
  readCachedLayout,
  setSidebarMode,
  shouldHostFrame,
  writeCachedLayout,
} from "../../utils/pageLayoutRuntime";
import "../../styles/CustomizePage.css";

const ENDPOINT = "/api/page-layout";
// Loading the layout is a background call: an expired token or a backend
// without the endpoint must not end in "Session Expired" (see NotificationBell).
const BACKGROUND_REQUEST = { _retry: true };

const CustomizePageContext = createContext({
  available: false,
  openCustomizePage: () => {},
  registerTopBar: () => undefined,
});

/** For TopBar: the menu entry's action, and telling us a top bar is on screen. */
export function useCustomizePage() {
  return useContext(CustomizePageContext);
}

/**
 * Loads, applies and saves the signed-in user's page layout for every page.
 * Mounted once, inside the router and around the whole app.
 */
export function CustomizePageProvider({ children }) {
  const location = useLocation();
  const host = getFrameHost();
  const publicPage = isUnframedPath(location.pathname);
  const username = !publicPage && isSignedIn() ? getUserName() : "";

  const [layout, setLayout] = useState(() => readCachedLayout(username));
  const [owner, setOwner] = useState(username);
  const [customizing, setCustomizing] = useState(false);
  const [menusShown, setMenusShown] = useState(false);
  const [topBars, setTopBars] = useState(0);
  const loadedFor = useRef(null);
  const lastPath = useRef(location.pathname);

  // Another user (or nobody) in this tab: never keep the previous one's layout.
  if (owner !== username) {
    setOwner(username);
    setLayout(readCachedLayout(username));
    setCustomizing(false);
    setMenusShown(false);
  }

  const accept = useCallback((user, saved) => {
    writeCachedLayout(user, saved);
    if (getUserName() !== user) return;
    setLayout(saved);
    setMenusShown(false);
    getFrameHost()?.onLayoutChange(saved);
  }, []);

  useEffect(() => {
    if (!username || loadedFor.current === username) return;
    loadedFor.current = username;
    const cachedBefore = JSON.stringify(readCachedLayout(username));
    axiosInstance
      .get(ENDPOINT, BACKGROUND_REQUEST)
      .then((res) => {
        // Saved here while this was on its way: the save is newer.
        if (JSON.stringify(readCachedLayout(username)) !== cachedBefore) return;
        accept(username, normalizePageLayout(res.data));
      })
      .catch(() => {
        // Keep this browser's copy; the next page load asks again.
      });
  }, [username, accept]);

  const save = useCallback(
    async (next) => {
      const user = getUserName();
      const res = await axiosInstance.put(ENDPOINT, next);
      accept(user, normalizePageLayout(res.data));
      toast.success("Page settings saved.");
    },
    [accept],
  );
  useEffect(() => exposePageLayoutApp({ save, followHostAddress }), [save]);

  const saveHere = async (next) => {
    await save(next);
    if (!host && needsFrame(next) && shouldHostFrame(location.pathname)) {
      window.location.reload();
    } else {
      setCustomizing(false);
    }
  };

  // ── moving in and out of the page frame ───────────────────────────────
  // Decided before the page mounts, so a page that must own the tab (payment)
  // never starts its work twice. Entering waits for a page that has just been
  // opened — a dashboard, or the first page after signing in — because it
  // reloads the tab; it never happens under a form being filled in.
  const mustLeave = Boolean(host) && publicPage;
  const mustEnter =
    !host &&
    !customizing &&
    (isDashboardPath(location.pathname) || isUnframedPath(lastPath.current)) &&
    shouldHostFrame(location.pathname);
  const moving = mustLeave || mustEnter;

  useEffect(() => {
    if (mustLeave) leaveFrame();
    else if (mustEnter) window.location.reload();
  }, [mustLeave, mustEnter]);

  useEffect(() => {
    lastPath.current = location.pathname;
  }, [location.pathname]);

  // ── applying it to the page ───────────────────────────────────────────
  const contentOnly = layout.contentOnly && !menusShown;
  useLayoutEffect(() => {
    applyLayoutToDocument(document, username ? { ...layout, contentOnly } : DEFAULT_PAGE_LAYOUT);
    setSidebarMode(username ? layout.sidebar : DEFAULT_PAGE_LAYOUT.sidebar);
  }, [layout, contentOnly, username]);

  const openCustomizePage = useCallback(() => {
    const frameHost = getFrameHost();
    if (frameHost) frameHost.openCustomizePage();
    else setCustomizing(true);
  }, []);
  const registerTopBar = useCallback(() => {
    setTopBars((n) => n + 1);
    return () => setTopBars((n) => n - 1);
  }, []);
  const context = useMemo(
    () => ({ available: Boolean(username), openCustomizePage, registerTopBar }),
    [username, openCustomizePage, registerTopBar],
  );

  if (moving) return null;

  return (
    <CustomizePageContext.Provider value={context}>
      {children}
      {username && (topBars === 0 || contentOnly) && (
        <div className="customize-page-floating">
          <Button variant="light" size="sm" className="border shadow-sm" onClick={openCustomizePage}>
            <FaSlidersH className="me-2" />
            Customize Page
          </Button>
          {contentOnly && topBars > 0 && (
            <Button variant="light" size="sm" className="border shadow-sm" onClick={() => setMenusShown(true)}>
              Show menus
            </Button>
          )}
        </div>
      )}
      {customizing && (
        <CustomizePageModal
          layout={layout}
          sourceDocument={document}
          framed={false}
          frameBlocked={isFrameBlocked()}
          onSave={saveHere}
          onClose={() => setCustomizing(false)}
        />
      )}
    </CustomizePageContext.Provider>
  );
}
