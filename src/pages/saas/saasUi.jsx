import React from "react";
// import { Badge, Card, Spinner } from "react-bootstrap";
import { Badge, Card, Spinner, Table } from "react-bootstrap"; // SAAS-LEDGER: and Table for the statement
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import Sidebar from "../../components/Sidebar";
import TopBar from "../../components/TopBar";
import BackButton from "../../components/BackButton";
import axiosInstance from "../../components/AxiosInstance";
import apiErrorMessage from "../../utils/apiErrorMessage";

export const API = "/api/super-admin/saas";

export const STATUS = {
  PENDING_ACTIVATION: ["Waiting for activation", "secondary"],
  TRIAL: ["Trial", "info"],
  ACTIVE: ["Active", "success"],
  PAST_DUE: ["Overdue", "warning"],
  READ_ONLY: ["Read-only", "danger"],
  CANCELLED: ["Cancelled", "dark"],
  DRAFT: ["Draft", "secondary"],
  PUBLISHED: ["Published", "success"],
  ARCHIVED: ["Archived", "dark"],
  ISSUED: ["To pay", "warning"],
  PAID: ["Paid", "success"],
  VOID: ["Void", "dark"],
  INITIATED: ["Waiting", "info"],
  VERIFIED: ["Received", "success"],
  FAILED: ["Not completed", "secondary"],
  ATTENTION: ["Needs attention", "danger"],
  SUSPENDED: ["Suspended", "danger"],
};

export function StatusBadge({ status, none = "No subscription" }) {
  const [label, color] = STATUS[status] || [status || none, "light"];
  return (
    <Badge bg={color} text={color === "light" || color === "warning" || color === "info" ? "dark" : undefined}>
      {label}
    </Badge>
  );
}

export const aed = (v) =>
  `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const period = (p) => (p === "YEAR" ? "yearly" : "monthly");
export const METHOD = { CCAVENUE: "Card", BANK_TRANSFER: "Bank transfer" };
export const when = (v) => (v ? new Date(v).toLocaleString() : "–");
export const KIND = { FIRST: "First invoice", RENEWAL: "Renewal", COMMISSION: "Commission" };

export function Page({ title, back, actions, loading, children }) {
  return (
    <div className="min-vh-100 bg-light d-flex flex-column">
      <TopBar />
      <div className="d-flex flex-grow-1">
        <Sidebar />
        <main className="flex-grow-1 p-4" style={{ minWidth: 0 }}>
          <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
            <BackButton fallback={back} />
            <h1 className="h5 mb-0">{title}</h1>
            <div className="ms-auto d-flex gap-2 flex-wrap">{actions}</div>
          </div>
          {loading ? <Spinner animation="border" role="status" aria-label="Loading" /> : children}
        </main>
      </div>
    </div>
  );
}

export function Section({ title, actions, children }) {
  return (
    <Card className="shadow-sm mb-3">
      <Card.Header className="d-flex align-items-center gap-2 flex-wrap">
        <span className="fw-semibold">{title}</span>
        <div className="ms-auto d-flex gap-2 flex-wrap">{actions}</div>
      </Card.Header>
      <Card.Body>{children}</Card.Body>
    </Card>
  );
}

/** Runs a request; shows the server's message when it is refused. Resolves to the data, or null. */
export async function call(request, done) {
  try {
    const res = await request;
    if (done) toast.success(done);
    return res?.data ?? null;
  } catch (e) {
    toast.error(apiErrorMessage(e, "This could not be done. Please try again."));
    return null;
  }
}

/** Asks for a reason (and, when named, one more value). Resolves to null when cancelled. */
export async function askReason(title, text, extra) {
  const res = await Swal.fire({
    title,
    text,
    input: "textarea",
    inputLabel: "Reason",
    inputValidator: (v) => (v && v.trim() ? undefined : "Please enter a reason."),
    showCancelButton: true,
    confirmButtonText: extra || title,
  });
  return res.isConfirmed ? res.value.trim() : null;
}

export async function askValue(title, options) {
  const res = await Swal.fire({ title, showCancelButton: true, ...options });
  return res.isConfirmed ? res.value : null;
}

/** The PDF needs the login token, so it is fetched and not linked. */
export async function openPdf(url) {
  const tab = window.open("", "_blank");
  const data = await call(axiosInstance.get(url, { responseType: "blob" }));
  if (!data) {
    tab?.close();
    return;
  }
  const link = URL.createObjectURL(data);
  if (tab) tab.location = link;
  else window.location.assign(link);
  setTimeout(() => URL.revokeObjectURL(link), 60000);
}

// SAAS-LEDGER (R-19): one company's account statement, for the platform and for the company itself.
/** Above zero the company owes it; below zero it is owed back to the company. */
export function balanceText(v) {
  const n = Number(v || 0);
  if (n > 0) return `Owed by the company: ${aed(n)}`;
  if (n < 0) return `Owed back to the company: ${aed(-n)}`;
  return "Nothing is open.";
}

export function Statement({ data, empty = "No entries yet" }) {
  const rows = data?.rows || [];
  return (
    <>
      <Table responsive size="sm" className="mb-2 align-middle">
        <thead><tr><th>Date</th><th>What</th><th>Document</th><th className="text-end">Debit</th><th className="text-end">Credit</th><th className="text-end">Balance</th></tr></thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={n}>
              <td className="text-nowrap">{r.entryDate}</td><td>{r.description}</td><td>{r.document || "–"}</td>
              <td className="text-end text-nowrap">{Number(r.debit) > 0 ? aed(r.debit) : ""}</td><td className="text-end text-nowrap">{Number(r.credit) > 0 ? aed(r.credit) : ""}</td>
              <td className="text-end text-nowrap">{aed(r.balance)}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={6} className="text-muted">{empty}</td></tr>}
        </tbody>
      </Table>
      <p className="mb-0 fw-semibold">{balanceText(data?.balance)}</p>
    </>
  );
}

/** A file that needs the login token: fetched, then saved under its name. */
export async function download(url, params, name) {
  const data = await call(axiosInstance.get(url, { params, responseType: "blob" }));
  if (!data) return;
  const link = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = link;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(link), 60000);
}
