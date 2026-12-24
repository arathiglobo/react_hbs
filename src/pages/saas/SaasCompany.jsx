import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Form, Table } from "react-bootstrap";
import { useNavigate, useParams } from "react-router-dom";
import Swal from "sweetalert2";
import axiosInstance from "../../components/AxiosInstance";
import { DocumentSettings } from "./CompanySettings";
import { API, aed, askReason, askValue, call, KIND, openPdf, Page, period, Section, StatusBadge } from "./saasUi";
import useSaasModule from "../../hooks/useSaasModule"; // SAAS-LEDGER-L2

const lastMonth = () => {
  const d = new Date();
  d.setDate(0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(new Date());

/** One company: subscription, checklist, invoices, sales register and logins. */
export default function SaasCompany() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [c, setC] = useState(null);
  const [plans, setPlans] = useState([]);
  const [choice, setChoice] = useState({ planId: "", billingPeriod: "MONTH" });
  const [month, setMonth] = useState(lastMonth());
  const [register, setRegister] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const { ledger } = useSaasModule(); // SAAS-LEDGER-L2: the "paid from" question only while the ledger is on

  const load = useCallback(async () => {
    const [company, p] = await Promise.all([call(axiosInstance.get(`${API}/companies/${encodeURIComponent(id)}`)), call(axiosInstance.get(`${API}/plans`))]);
    setC(company);
    setPlans((p?.plans || []).filter((x) => x.status === "PUBLISHED" && (!x.companyProfileId || String(x.companyProfileId) === String(id))));
    setLoading(false);
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  /** One change at a time; the page is read again afterwards, also when it was refused. */
  const run = async (request, done) => {
    setBusy(true);
    const data = await call(request(), done);
    await load();
    setBusy(false);
    return data;
  };

  if (loading || !c) return <Page title="Company" back="/saas/companies" loading={loading}><p>This company could not be loaded.</p></Page>;

  const s = c.subscription;
  const open = s && s.status !== "CANCELLED";
  const url = s && `${API}/subscriptions/${s.id}`;
  const withReason = async (title, text, path, done, body = {}) => {
    const reason = await askReason(title, text);
    if (reason) run(() => axiosInstance.post(`${url}/${path}`, { ...body, reason }), done);
  };
  const trial = async () => {
    const days = await askValue("Start trial", { input: "number", inputLabel: "Number of days", inputAttributes: { min: 1, max: 365 }, inputValidator: (v) => (Number(v) >= 1 ? undefined : "Please enter the number of days.") });
    if (days) withReason("Start trial", `${days} days, starting today.`, "trial", "Trial started", { days: Number(days) });
  };
  const assign = () => run(() => axiosInstance.post(`${API}/companies/${c.id}/subscription`, { planId: Number(choice.planId), billingPeriod: choice.billingPeriod }), "Plan assigned");
  const changePlan = () => withReason("Change plan", "The new plan's limits apply at once; its price applies from the next invoice.", "plan", "Plan changed", { planId: Number(choice.planId), billingPeriod: choice.billingPeriod });

  const inv = (i, path, body, done) => run(() => axiosInstance.post(`${API}/invoices/${i.id}/${path}`, body || {}), done);
  const issue = async (i) => {
    if (await askValue("Issue invoice", { text: "It gets its number and PDF now and cannot be changed afterwards.", confirmButtonText: "Issue" })) inv(i, "issue", null, "Invoice issued");
  };
  const voidInvoice = async (i) => {
    const reason = await askReason("Void invoice", `${i.number}, ${aed(i.total)}. The number is not used again.`);
    if (reason) inv(i, "void", { reason }, "Invoice voided");
  };
  const transfer = async (i) => {
    const reference = await askValue("Record bank transfer", { text: `${i.number}: ${aed(i.total)} received in full.`, input: "text", inputLabel: "Bank reference", inputValidator: (v) => (v && v.trim() ? undefined : "Please enter the bank reference.") });
    if (!reference) return;
    const receivedDate = await askValue("Day it was received", { input: "date", inputValue: today(), inputValidator: (v) => (v ? undefined : "Please choose a day.") });
    if (receivedDate) inv(i, "transfer", { reference, receivedDate, amount: i.total }, "Payment recorded");
  };
  const discard = (i) => run(() => axiosInstance.delete(`${API}/invoices/${i.id}`), "Draft removed");
  // SAAS-CREDIT-NOTE: a credit against a paid invoice; it records the credit, it does not pay anything back
  const creditNote = async (i) => {
    const left = (Number(i.total) - Number(i.credited || 0)).toFixed(2);
    const amount = await askValue("Credit note", { text: `${i.number}: up to ${aed(left)} (VAT included) can still be credited. This step pays nothing back.`, input: "number", inputValue: left,
      inputAttributes: { min: "0.01", max: left, step: "0.01" }, inputValidator: (v) => (Number(v) > 0 && Number(v) <= Number(left) && /^\d+(\.\d{1,2})?$/.test(v) ? undefined : `Please enter an amount from 0.01 to ${left}.`) });
    if (!amount) return;
    const reason = await askReason("Reason for the credit note", `${aed(amount)} for invoice ${i.number}.`);
    if (!reason) return;
    const refundReference = await askValue("Paid back already?", { text: "If the money was already paid back, enter the bank or CC Avenue refund reference. Otherwise leave it empty.", input: "text", inputLabel: "Refund reference (optional)", confirmButtonText: "Issue credit note" });
    if (refundReference === null) return;
    // inv(i, "credit-notes", { amount: Number(amount), reason, refundReference: refundReference.trim() || null }, "Credit note issued");
    // SAAS-LEDGER-L2 (owner decision L-2): with a refund reference, where the money came from
    let refundPaidFrom = null;
    if (ledger && refundReference.trim()) {
      refundPaidFrom = await askValue("Paid from", { input: "select", inputOptions: { BANK: "From the bank", CCAVENUE: "Taken by CC Avenue from its next payout" }, inputValue: "BANK", confirmButtonText: "Issue credit note" });
      if (refundPaidFrom === null) return;
    }
    inv(i, "credit-notes", { amount: Number(amount), reason, refundReference: refundReference.trim() || null, ...(refundPaidFrom ? { refundPaidFrom } : {}) }, "Credit note issued");
  };

  const base = `${API}/companies/${c.id}`;
  const setAccess = async (on) => {
    const reason = await askReason(on ? "Open company" : "Suspend company", on ? "Everybody of this company can sign in again." : "Nobody of this company can sign in, not even to read. Use read-only mode for unpaid invoices.");
    if (reason) run(() => axiosInstance.post(`${base}/access`, { on, reason }), on ? "Company is open" : "Company suspended");
  };
  const switchLogin = (l) => run(() => axiosInstance.post(`${base}/logins/${l.id}`, { on: !l.active }), l.active ? "Login switched off" : "Login switched on");
  const addAdmin = async () => {
    const res = await Swal.fire({
      title: "Add administrator",
      html: '<input id="adm-name" class="swal2-input" placeholder="User name" aria-label="User name" autocomplete="off"><input id="adm-pass" type="password" class="swal2-input" placeholder="Password" aria-label="Password" autocomplete="new-password">',
      showCancelButton: true,
      confirmButtonText: "Add",
      preConfirm: () => ({ username: document.getElementById("adm-name").value, password: document.getElementById("adm-pass").value }),
    });
    if (res.isConfirmed) run(() => axiosInstance.post(`${base}/admins`, res.value), "Administrator added");
  };
  const decline = async () => {
    const reason = await askReason("Decline request", "The company reads this reason.");
    if (reason) run(() => axiosInstance.post(`${url}/request/decline`, { reason }), "Request declined");
  };

  const showRegister = async () => setRegister(await call(axiosInstance.get(`${API}/companies/${c.id}/register`, { params: { month } })));
  const ready = s?.checklist?.every((i) => i.done || i.accepted);

  const planPicker = (label, go) => (
    <div className="d-flex gap-2 flex-wrap align-items-end">
      <Form.Group controlId="pick-plan"><Form.Label className="small mb-0">Plan</Form.Label>
        <Form.Select size="sm" value={choice.planId} onChange={(e) => setChoice({ ...choice, planId: e.target.value })}>
          <option value="">Choose a plan</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Form.Select></Form.Group>
      <Form.Group controlId="pick-period"><Form.Label className="small mb-0">Billing</Form.Label>
        <Form.Select size="sm" value={choice.billingPeriod} onChange={(e) => setChoice({ ...choice, billingPeriod: e.target.value })}>
          <option value="MONTH">Monthly</option><option value="YEAR">Yearly</option>
        </Form.Select></Form.Group>
      <Button size="sm" disabled={!choice.planId || busy} onClick={go}>{label}</Button>
    </div>
  );

  return (
    <Page title={c.companyName} back="/saas/companies">
      {c.platformCompany && <Alert variant="info">This company runs the platform. It has no subscription and is never limited.</Alert>}

      {s?.request && (
        <Alert variant="info" className="d-flex align-items-center gap-2 flex-wrap">
          <span>
            {s.request.actor} {s.request.event === "REQUEST_CANCEL" ? "asks to end the subscription." : `asks for the plan ${s.request.requestedPlanName}, ${period(s.request.requestedPeriod)}.`} {s.request.note}
          </span>
          <span className="ms-auto d-flex gap-2">
            {s.request.event === "REQUEST_PLAN" && <Button size="sm" disabled={busy} onClick={() => withReason("Change plan", "The new plan's limits apply at once; its price applies from the next invoice.", "plan", "Plan changed", { planId: s.request.requestedPlanId, billingPeriod: s.request.requestedPeriod })}>Change plan</Button>}
            <Button size="sm" variant="outline-secondary" disabled={busy} onClick={decline}>Decline</Button>
          </span>
        </Alert>
      )}

      <Section
        title={<>Company {c.access && c.access.status !== "ACTIVE" && <StatusBadge status="SUSPENDED" />}</>}
        actions={
          <>
            <Button size="sm" variant="outline-primary" onClick={() => navigate(`/company-profile?edit=${c.id}`)}>Edit profile</Button>
            {c.access && (c.access.status === "ACTIVE"
              ? <Button size="sm" variant="outline-danger" disabled={busy} onClick={() => setAccess(false)}>Suspend company</Button>
              : <Button size="sm" disabled={busy} onClick={() => setAccess(true)}>Open company</Button>)}
          </>
        }
      >
        {c.access && c.access.status !== "ACTIVE" && <Alert variant="danger">Suspended by {c.access.changedBy}: {c.access.reason}</Alert>}
        <p className="mb-0">
          {c.companyCode}. {[c.profile?.authorizedPerson, c.profile?.mailId, c.profile?.telephone || c.profile?.mobile, c.profile?.website, c.profile?.address].filter(Boolean).join(", ")}
          {!c.profile?.hasLogo && " No logo yet."}
        </p>
      </Section>

      {!c.platformCompany && !open && <Section title={s ? "New subscription" : "Subscription"}>{s && <p>The last subscription was cancelled; the company is read-only.</p>}{planPicker("Assign plan", assign)}</Section>}

      {open && (
        <Section
          title={<>Subscription <StatusBadge status={s.status} /></>}
          actions={
            <>
              {s.status === "PENDING_ACTIVATION" && !s.trialUsed && <Button size="sm" variant="outline-primary" disabled={busy} onClick={trial}>Start trial</Button>}
              {!s.activatedAt && <Button size="sm" disabled={busy || !ready} onClick={() => withReason("Activate", "The paid period starts today.", "activate", "Activated")}>Activate</Button>}
              {s.status === "READ_ONLY" && <Button size="sm" disabled={busy} onClick={() => withReason("Reactivate", "Everybody of this company can work again.", "reactivate", "Reactivated")}>Reactivate</Button>}
              {["TRIAL", "ACTIVE", "PAST_DUE"].includes(s.status) && <Button size="sm" variant="outline-danger" disabled={busy} onClick={() => withReason("Make read-only", "Everybody of this company can still view, print and cancel, but not book or change anything.", "suspend", "Now read-only")}>Make read-only</Button>}
              <Button size="sm" variant="outline-danger" disabled={busy} onClick={() => withReason("Cancel subscription", "This cannot be undone. The company stays read-only.", "cancel", "Cancelled")}>Cancel subscription</Button>
            </>
          }
        >
          <p>{s.planName}, {period(s.billingPeriod)}. {s.currentPeriodEnd ? `${s.currentPeriodStart} to ${s.currentPeriodEnd}.` : "Not started yet."}</p>
          {!s.activatedAt && (
            <Table size="sm" className="mb-3" style={{ maxWidth: 760 }}>
              <thead><tr><th>Before activation</th><th>State</th><th /></tr></thead>
              <tbody>
                {s.checklist.map((i) => (
                  <tr key={i.code}>
                    <td>{i.label}</td>
                    <td>{i.done ? "Done" : i.accepted ? `Accepted by ${i.accepted.actor}: ${i.accepted.reason}` : "Missing"}</td>
                    <td className="text-end">{i.canAccept && <Button size="sm" variant="link" onClick={() => withReason("Accept without it", i.label, "accept", "Accepted", { item: i.code })}>Accept without it</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {planPicker("Change plan", changePlan)}
        </Section>
      )}

      {s && (
        <Section title="Invoices" actions={open && <Button size="sm" disabled={busy} onClick={() => run(() => axiosInstance.post(`${url}/invoices`), "Draft made")}>{s.activatedAt ? "Make renewal invoice" : "Make first invoice"}</Button>}>
          <Table responsive className="mb-0 align-middle">
            <thead><tr><th>Number</th><th>For</th><th>Period</th><th>Due</th><th className="text-end">Total</th><th>Status</th><th /></tr></thead>
            <tbody>
              {(c.invoices || []).map((i) => (
                <tr key={i.id}>
                  <td>{i.number || "–"}</td><td>{KIND[i.kind]}</td><td className="text-nowrap">{i.periodStart} to {i.periodEnd}</td><td className={i.overdue ? "text-danger" : ""}>{i.dueDate || "–"}</td>
                  <td className="text-end text-nowrap">{aed(i.total)}{i.status === "DRAFT" && <div className="small text-muted">before VAT rules</div>}{Number(i.credited) > 0 && <div className="small text-muted">credited {aed(i.credited)}</div>}</td><td><StatusBadge status={i.status} /></td>
                  <td className="text-end">
                    {i.status === "DRAFT" && <><Button size="sm" variant="link" disabled={busy} onClick={() => issue(i)}>Issue</Button><Button size="sm" variant="link" className="text-danger" disabled={busy} onClick={() => discard(i)}>Remove</Button></>}
                    {/* SAAS-TRANSFER-OFFER: only offered when setting S-16 allows bank transfers (the server refuses them otherwise) */}
                    {i.status === "ISSUED" && <>{c.transfersAllowed !== false && <Button size="sm" variant="link" disabled={busy} onClick={() => transfer(i)}>Record transfer</Button>}<Button size="sm" variant="link" className="text-danger" disabled={busy} onClick={() => voidInvoice(i)}>Void</Button></>}
                    {i.status === "PAID" && Number(i.credited || 0) < Number(i.total) && <Button size="sm" variant="link" disabled={busy} onClick={() => creditNote(i)}>Credit note</Button>}
                    {i.status !== "DRAFT" && <Button size="sm" variant="link" onClick={() => openPdf(`${API}/invoices/${i.id}/pdf`)}>PDF</Button>}
                  </td>
                </tr>
              ))}
              {!c.invoices?.length && <tr><td colSpan={7} className="text-muted">No invoices yet</td></tr>}
            </tbody>
          </Table>
        </Section>
      )}

      <Section
        title="Sales by month"
        actions={<><Form.Control size="sm" type="month" aria-label="Month" value={month} onChange={(e) => { setMonth(e.target.value); setRegister(null); }} /><Button size="sm" variant="outline-primary" onClick={showRegister}>Show</Button></>}
      >
        {!register && <p className="text-muted mb-0">Choose a month to see the company's bookings and sales.</p>}
        {register && (
          <>
            <Table size="sm" style={{ maxWidth: 700 }}>
              <thead><tr><th>Product</th><th className="text-end">Bookings</th><th className="text-end">Cancelled</th><th className="text-end">Sales</th></tr></thead>
              <tbody>
                {register.products.map((p) => <tr key={p.product}><td>{p.product}</td><td className="text-end">{p.bookings}</td><td className="text-end">{p.cancelled}</td><td className="text-end text-nowrap">{aed(p.sales)}</td></tr>)}
                <tr className="fw-semibold"><td>Total</td><td className="text-end">{register.bookings}</td><td /><td className="text-end text-nowrap">{aed(register.sales)}</td></tr>
              </tbody>
            </Table>
            {register.otherCurrency > 0 && <p>{register.otherCurrency} bookings are in another currency and are not in the sales.</p>}
            {register.commission != null && (
              <p className="mb-0">
                Commission {register.commissionPercent}%: {aed(register.commission)}{" "}
                {open && <Button size="sm" variant="outline-primary" disabled={busy} onClick={() => run(() => axiosInstance.post(`${url}/invoices`, null, { params: { commissionMonth: register.month } }), "Draft made")}>Make commission invoice</Button>}
              </p>
            )}
          </>
        )}
      </Section>

      {!c.platformCompany && <Section title="Vouchers and invoices of this company"><DocumentSettings url={`${base}/settings`} /></Section>}

      <Section actions={<Button size="sm" variant="outline-primary" disabled={busy} onClick={addAdmin}>Add administrator</Button>} title={`Logins (${c.users} staff and admins, ${c.agents} agents)`}>
        <Table size="sm" responsive className="mb-0">
          <thead><tr><th>User name</th><th>Type</th><th>State</th><th /></tr></thead>
          <tbody>{c.logins.map((l) => <tr key={l.id}><td>{l.username}</td><td>{l.type}</td><td>{l.active ? "On" : "Off"}</td><td className="text-end">{["ADMIN", "STAFF"].includes(l.type.toUpperCase()) && <Button size="sm" variant="link" disabled={busy} onClick={() => switchLogin(l)}>{l.active ? "Switch off" : "Switch on"}</Button>}</td></tr>)}</tbody>
        </Table>
      </Section>

      {s?.history && (
        <Section title="History">
          <Table size="sm" responsive className="mb-0">
            <thead><tr><th>When</th><th>What</th><th>By</th><th>Reason</th></tr></thead>
            <tbody>{s.history.map((h) => <tr key={`${h.createdAt}${h.event}`}><td>{new Date(h.createdAt).toLocaleString()}</td><td>{h.event.replace(/_/g, " ").toLowerCase()}</td><td>{h.actor}</td><td>{h.reason}</td></tr>)}</tbody>
          </Table>
        </Section>
      )}
    </Page>
  );
}
