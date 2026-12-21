import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axiosInstance from "./AxiosInstance";
import useSaasModule from "../hooks/useSaasModule";
import { getAuthToken, getUserRole } from "../utils/authSession";

/** Sent by AxiosInstance when the server refuses something because the company is read-only. */
export const READ_ONLY_EVENT = "tenantReadOnly";

const TEXT = {
  PENDING_ACTIVATION: "Your company's account is not active yet, so nothing can be booked.",
  PAST_DUE: "Your company's subscription has ended. Please pay the open invoice to avoid read-only mode.",
  READ_ONLY: "Your company's account is read-only. You can view, print and cancel bookings.",
  CANCELLED: "Your company's subscription was cancelled. You can view, print and cancel bookings.",
};

/** A line above every page while the subscription needs attention. Nothing while the module is off. */
export default function SubscriptionBanner() {
  const { enabled, platform } = useSaasModule();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [message, setMessage] = useState(null);
  const roles = getUserRole().toLowerCase().split(",").map((r) => r.trim());
  const staff = enabled && !platform && (roles.includes("admin") || roles.includes("staff"));

  useEffect(() => {
    const refused = (e) => setMessage(e.detail || TEXT.READ_ONLY);
    window.addEventListener(READ_ONLY_EVENT, refused);
    return () => window.removeEventListener(READ_ONLY_EVENT, refused);
  }, []);

  // Asked again on every page, so a reactivated company loses the line without a new login.
  useEffect(() => {
    setMessage(null);
    if (!staff || !getAuthToken()) {
      setStatus(null);
      return undefined;
    }
    let cancelled = false;
    axiosInstance
      .get("/api/company/subscription")
      .then((res) => !cancelled && setStatus(res?.data?.status || null))
      .catch(() => !cancelled && setStatus(null));
    return () => {
      cancelled = true;
    };
  }, [staff, pathname]);

  const text = TEXT[status] || message;
  if (!text || !getAuthToken() || pathname === "/billing") return null; // that page says it itself
  return (
    <div role="status" className="bg-warning text-dark text-center px-3 py-2 small">
      {text}{" "}
      {staff && roles.includes("admin") && (
        <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => navigate("/billing")}>Open billing</button>
      )}
    </div>
  );
}
