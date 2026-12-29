import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Alert, Button, Modal, Spinner } from "react-bootstrap";
import axiosInstance from "../AxiosInstance";
import AuthenticatorSetup from "./AuthenticatorSetup";
import {
  clearAuthSession,
  getUserName,
  isAuthenticatorReady,
  setAuthenticatorReady,
} from "../../utils/authSession";
import { isSignedIn, isUnframedPath } from "../../utils/pageLayoutRuntime";
import { AUTHENTICATOR_REQUIRED_EVENT, canUseAuthenticator } from "../../utils/twoFactorAccess";

/**
 * Pages that open without the check: sign-in, registration and the other public
 * pages, and the hand-over to CC Avenue. The role picker is on that same list,
 * but it comes after signing in, so it is checked like any other page.
 */
const isOpenPage = (pathname) =>
  isUnframedPath(pathname) && !/^\/select-userrole\/*$/i.test(pathname);

const fetchStatus = async () => (await axiosInstance.get("/api/two-factor/status")).data;

const needsSetup = (status) => Boolean(status?.mandatory) && !status?.enabled;

const logOut = async () => {
  // Same order as TopBar: the server closes the login record while the token is
  // still here.
  try {
    await axiosInstance.post("/auth/logout", {}, { withCredentials: true });
  } catch {
    // Best-effort: still finish the client-side logout if the call fails.
  }
  clearAuthSession();
  window.location.href = "/login";
};

/**
 * Google Authenticator is mandatory for every login except super admins. Right
 * after signing in, a login that has not set it up gets a window that cannot be
 * closed: set it up, or log out. The page behind it does not open until then.
 *
 * Mounted once, around the whole app. The server enforces the same rule
 * (AuthenticatorRequiredFilter); its refusal reaches this component as
 * AUTHENTICATOR_REQUIRED_EVENT — for example when a super admin resets the
 * authenticator of someone who is working. Then the page stays open behind the
 * window, so nothing typed into it is lost.
 *
 * phase: checking → setup → done, or failed when the status could not be read.
 */
const AuthenticatorGate = ({ children }) => {
  const { pathname } = useLocation();
  const username = getUserName();
  const applies = isSignedIn() && canUseAuthenticator() && !isOpenPage(pathname);

  const [check, setCheck] = useState(null);
  const mine = check?.username === username ? check : null;
  const phase = mine?.phase ?? (isAuthenticatorReady() ? null : "unknown");
  const appOpen = !applies || phase === null || Boolean(mine?.appOpen);

  const latest = useRef({});
  latest.current = { applies, phase };

  const load = useCallback(async (user, keepAppOpen) => {
    const show = (next) => setCheck({ username: user, phase: next, appOpen: keepAppOpen });
    const pass = () => {
      setAuthenticatorReady();
      setCheck(null);
    };
    show("checking");
    try {
      const status = await fetchStatus();
      if (getUserName() !== user) return;
      if (needsSetup(status)) show("setup");
      else pass();
    } catch (error) {
      if (getUserName() !== user) {
        setCheck(null); // signed out meanwhile
      } else if (error?.response?.status === 400) {
        // The server's own answer: this login has no authenticator to set up.
        pass();
      } else {
        show("failed");
      }
    }
  }, []);

  useEffect(() => {
    if (applies && phase === "unknown") load(username, false);
  }, [applies, phase, username, load]);

  // The server refused a request because the authenticator is missing.
  useEffect(() => {
    const onRequired = () => {
      const now = latest.current;
      if (["checking", "setup", "done"].includes(now.phase)) return;
      setAuthenticatorReady(false);
      if (now.applies) load(getUserName(), true);
      else setCheck(null);
    };
    window.addEventListener(AUTHENTICATOR_REQUIRED_EVENT, onRequired);
    return () => window.removeEventListener(AUTHENTICATOR_REQUIRED_EVENT, onRequired);
  }, [load]);

  // Set up in another tab meanwhile: carry on here without asking again.
  useEffect(() => {
    if (phase !== "setup") return undefined;
    const recheck = async () => {
      try {
        const status = await fetchStatus();
        if (getUserName() !== username || latest.current.phase !== "setup" || needsSetup(status)) return;
        setAuthenticatorReady();
        setCheck(null);
      } catch {
        // The window stays; the next focus asks again.
      }
    };
    window.addEventListener("focus", recheck);
    return () => window.removeEventListener("focus", recheck);
  }, [phase, username]);

  const finish = () => {
    setAuthenticatorReady();
    setCheck({ ...mine, phase: "done" });
  };

  return (
    <>
      {appOpen && children}

      {applies && !appOpen && (phase === "unknown" || phase === "checking") && (
        <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light">
          <Spinner animation="border" variant="primary" role="status">
            <span className="visually-hidden">Loading…</span>
          </Spinner>
        </div>
      )}

      {applies && !appOpen && phase === "failed" && (
        <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light p-3">
          <Alert variant="warning" className="text-center mb-0" style={{ maxWidth: 440 }}>
            <p>We could not check your Google Authenticator. Please try again.</p>
            <div className="d-flex gap-2 justify-content-center">
              <Button variant="primary" onClick={() => load(username, false)}>
                Try again
              </Button>
              <Button variant="outline-secondary" onClick={logOut}>
                Log out
              </Button>
            </div>
          </Alert>
        </div>
      )}

      {applies && (phase === "setup" || phase === "done") && (
        <Modal
          show
          backdrop="static"
          keyboard={false}
          centered
          aria-labelledby="authenticator-gate-title"
        >
          <Modal.Header>
            <Modal.Title id="authenticator-gate-title" as="h5">
              {phase === "done" ? "Google Authenticator is set up" : "Set up Google Authenticator"}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {phase === "done" ? (
              <>
                <p className="mb-0">
                  From now on you will be asked for a code from Google Authenticator when you sign in.
                </p>
                {mine?.appOpen && (
                  <p className="text-muted small mb-0 mt-2">
                    If something on the page did not load, refresh the page.
                  </p>
                )}
              </>
            ) : (
              <>
                <p>
                  To keep your account safe, Google Authenticator is required. Set it up now to
                  continue.
                </p>
                <p className="text-muted small">
                  Don't have the app yet? Install{" "}
                  <a
                    href="https://support.google.com/accounts/answer/1066447"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Google Authenticator
                  </a>{" "}
                  on your phone first.
                </p>
                <AuthenticatorSetup
                  title="Confirm it's you"
                  intro="Enter the password you sign in with and pick a name for this device. We'll then show a QR code to scan with Google Authenticator."
                  onDone={finish}
                />
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            {phase === "done" ? (
              <Button variant="primary" onClick={() => setCheck(null)}>
                Continue
              </Button>
            ) : (
              <Button variant="link" className="text-muted" onClick={logOut}>
                Log out
              </Button>
            )}
          </Modal.Footer>
        </Modal>
      )}
    </>
  );
};

export default AuthenticatorGate;
