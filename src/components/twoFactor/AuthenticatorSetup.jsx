import React, { useState } from "react";
import { Alert, Button, Form } from "react-bootstrap";
import axiosInstance from "../AxiosInstance";

const formatManualKey = (key) =>
  (key || "").replace(/\s+/g, "").match(/.{1,4}/g)?.join(" ") || "";

/**
 * Setting up one Google Authenticator device: password + device name, then the
 * QR code (or the key to type in) with the first 6-digit code. Used by the
 * Two-Factor Authentication page and by the mandatory setup window
 * (AuthenticatorGate).
 *
 * The backend answers a mistake with 400 (never 401/403), so it is shown here
 * instead of ending in the session-expired flow.
 *
 *   title / intro   text above the password step
 *   onScanning      told true once the QR code is on screen
 *   onDone          the device is verified; may return a promise
 *   onCancel        leaves the setup. Without it there is no way out of the
 *                   form, only back from the QR code to the password step.
 */
const AuthenticatorSetup = ({ title, intro, onScanning, onDone, onCancel }) => {
  const [password, setPassword] = useState("");
  const [deviceName, setDeviceName] = useState("");
  const [setup, setSetup] = useState(null);
  const [showManualKey, setShowManualKey] = useState(false);
  const [keyCopied, setKeyCopied] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const start = async (e) => {
    e.preventDefault();
    if (!password.trim()) {
      setError("Your password is required.");
      return;
    }
    if (!deviceName.trim()) {
      setError("Please give this device a name.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data } = await axiosInstance.post("/api/two-factor/setup", {
        password,
        deviceName: deviceName.trim(),
      });
      setSetup({
        qrCode: data?.qrCodeDataUri || "",
        manualEntryKey: data?.manualEntryKey || "",
        account: data?.account || "",
        issuer: data?.issuer || "",
        digits: data?.digits || 6,
        periodSeconds: data?.periodSeconds || 30,
      });
      setPassword("");
      setCode("");
      onScanning?.(true);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Could not start two-factor setup. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const backToPassword = () => {
    setSetup(null);
    setShowManualKey(false);
    setKeyCopied(false);
    setCode("");
    setError("");
    onScanning?.(false);
  };

  const verify = async (e) => {
    e.preventDefault();
    if (code.length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await axiosInstance.post("/api/two-factor/verify-setup", { otp: code });
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "That code wasn't accepted. Please try again.",
      );
      setCode("");
      setBusy(false);
      return;
    }
    await onDone();
  };

  const copyManualKey = async () => {
    const key = setup?.manualEntryKey || "";
    if (!key) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(key);
      } else {
        const ta = document.createElement("textarea");
        ta.value = key;
        ta.setAttribute("readonly", "");
        ta.style.position = "absolute";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setKeyCopied(true);
      setTimeout(() => setKeyCopied(false), 1800);
    } catch {
      setError("Could not copy the key. Please select and copy it manually.");
    }
  };

  if (!setup) {
    return (
      <Form onSubmit={start} className="border rounded-3 p-3 mb-3">
        <div className="fw-semibold mb-2">{title}</div>
        <p className="text-muted small">{intro}</p>
        <Form.Group className="mb-3" controlId="setupPassword">
          <Form.Label>Password</Form.Label>
          <Form.Control
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            isInvalid={!!error}
          />
        </Form.Group>
        <Form.Group className="mb-3" controlId="setupDeviceName">
          <Form.Label>Device name</Form.Label>
          <Form.Control
            type="text"
            placeholder="e.g. iPhone 15, Work MacBook"
            value={deviceName}
            maxLength={60}
            onChange={(e) => setDeviceName(e.target.value)}
            isInvalid={!!error}
          />
          <Form.Text className="text-muted">
            Only you see this — it just helps you tell your devices apart.
          </Form.Text>
        </Form.Group>
        {error && <div className="text-danger small mb-2">{error}</div>}
        <div className="d-flex gap-2">
          <Button variant="primary" type="submit" disabled={busy} className="flex-grow-1">
            {busy ? "Preparing…" : "Continue"}
          </Button>
          {onCancel && (
            <Button variant="outline-secondary" type="button" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          )}
        </div>
      </Form>
    );
  }

  return (
    <div className="mb-4">
      <Alert variant="info" className="mb-3">
        <strong>Step 1.</strong> Open Google Authenticator and scan this QR code
        — or, on a desktop, use the setup key below.
        <br />
        <strong>Step 2.</strong> Enter the 6-digit code it shows to confirm.
      </Alert>

      <div className="text-center mb-3">
        <img
          src={setup.qrCode}
          alt="Two-factor authentication QR code"
          style={{
            width: 200,
            height: 200,
            border: "1px solid #e0e0e0",
            borderRadius: 8,
            padding: 8,
            background: "#fff",
          }}
        />
      </div>

      {setup.manualEntryKey && (
        <div className="mb-3">
          {!showManualKey ? (
            <div className="text-center">
              <button
                type="button"
                className="btn btn-link p-0"
                style={{ fontSize: 13 }}
                onClick={() => setShowManualKey(true)}
              >
                <i className="fas fa-desktop me-2"></i>
                Can't scan? Enter this key manually
              </button>
            </div>
          ) : (
            <div className="border rounded-3 p-3" style={{ background: "#f8f9fa" }}>
              <div className="fw-semibold mb-2" style={{ fontSize: 13 }}>
                Set up on a desktop authenticator
              </div>
              <div className="text-muted mb-2" style={{ fontSize: 12 }}>
                In your authenticator app, add a new entry by hand and paste
                this key.
              </div>

              <div className="text-muted" style={{ fontSize: 11 }}>
                Setup key
              </div>
              <div className="d-flex align-items-stretch gap-2 mb-2">
                <code
                  style={{
                    flexGrow: 1,
                    padding: "8px 10px",
                    background: "#fff",
                    border: "1px solid #dee2e6",
                    borderRadius: 6,
                    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                    fontSize: 13,
                    letterSpacing: "0.05em",
                    wordBreak: "break-all",
                    color: "#212529",
                    userSelect: "all",
                  }}
                >
                  {formatManualKey(setup.manualEntryKey)}
                </code>
                <Button
                  variant={keyCopied ? "success" : "outline-secondary"}
                  size="sm"
                  type="button"
                  onClick={copyManualKey}
                  style={{ whiteSpace: "nowrap" }}
                >
                  <i className={keyCopied ? "fas fa-check me-1" : "far fa-copy me-1"}></i>
                  {keyCopied ? "Copied" : "Copy"}
                </Button>
              </div>

              <div className="d-flex flex-wrap gap-3 text-muted" style={{ fontSize: 12 }}>
                <span>
                  <strong>Account:</strong> {setup.account}
                </span>
                <span>
                  <strong>Issuer:</strong> {setup.issuer}
                </span>
                <span>
                  <strong>Type:</strong> Time-based
                </span>
                <span>
                  <strong>Digits:</strong> {setup.digits}
                </span>
                <span>
                  <strong>Interval:</strong> {setup.periodSeconds}s
                </span>
              </div>

              <div className="text-end mt-2">
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0"
                  style={{ fontSize: 12 }}
                  onClick={() => setShowManualKey(false)}
                >
                  Hide
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <Form onSubmit={verify}>
        <Form.Group className="mb-3" controlId="setupCode">
          <Form.Label>Verification code</Form.Label>
          <Form.Control
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            isInvalid={!!error}
            style={{
              textAlign: "center",
              letterSpacing: "0.4em",
              fontSize: 20,
              fontWeight: 600,
            }}
          />
          {error && <div className="text-danger small mt-1">{error}</div>}
        </Form.Group>

        <div className="d-flex gap-2">
          <Button variant="primary" type="submit" disabled={busy} className="flex-grow-1">
            {busy ? "Verifying…" : "Confirm device"}
          </Button>
          <Button
            variant="outline-secondary"
            type="button"
            onClick={onCancel || backToPassword}
            disabled={busy}
          >
            {onCancel ? "Cancel" : "Start again"}
          </Button>
        </div>
      </Form>
    </div>
  );
};

export default AuthenticatorSetup;
