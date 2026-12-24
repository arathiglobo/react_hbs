import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Form, Table } from "react-bootstrap";
import { useSearchParams } from "react-router-dom";
import axiosInstance from "../../components/AxiosInstance";
// import { aed, askReason, call, KIND, METHOD, openPdf, Page, period, Section, StatusBadge, when } from "./saasUi";
import { aed, askReason, call, KIND, METHOD, openPdf, Page, period, Section, Statement, StatusBadge, when } from "./saasUi"; // SAAS-LEDGER: and Statement
import useSaasModule from "../../hooks/useSaasModule"; // SAAS-LEDGER

const API = "/api/company/subscription";
const POLL_MS = 10000; // the server asks CC Avenue at most every 10 seconds
const POLLS = 12;

/** CC Avenue's page opens from a form post in this tab. */
export function sendToGateway({ gatewayUrl, accessCode, encRequest }) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = gatewayUrl;
  Object.entries({ encRequest, access_code: accessCode }).forEach(([name, value]) => {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  });
  document.body.appendChild(form);
  form.submit();
}

/** A company administrator's own plan, use and invoices. */
export default function Billing() {
  const [params] = useSearchParams();
  const order = params.get("order");
  const [own, setOwn] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [creditNotes, setCreditNotes] = useState([]); // SAAS-CREDIT-NOTE
  const { ledger } = useSaasModule(); // SAAS-LEDGER: the account statement only while hbs.saas.ledger.enabled is on
  const [statement, setStatement] = useState(null); // SAAS-LEDGER
  const [plans, setPlans] = useState([]);
  const [wish, setWish] = useState({ planId: "", billingPeriod: "MONTH", note: "" });
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);

  const load = useCallback(async () => {
    const o = await call(axiosInstance.get(API));
    setOwn(o);
    if (o?.status) {
      // const [i, p, pl] = await Promise.all([call(axiosInstance.get(`${API}/invoices`)), call(axiosInstance.get(`${API}/payments`)), call(axiosInstance.get(`${API}/plans`))]);
      const [i, p, pl, n] = await Promise.all([call(axiosInstance.get(`${API}/invoices`)), call(axiosInstance.get(`${API}/payments`)), call(axiosInstance.get(`${API}/plans`)),
        call(axiosInstance.get(`${API}/credit-notes`))]);
      setCreditNotes(n || []);
      setInvoices(i || []);
      setPayments(p || []);
      setPlans(pl || []);
    }
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  // SAAS-LEDGER (R-19): read again whenever the invoices and payments are; quiet when it is not there
  useEffect(() => {
    let stale = false;
    if (ledger && own?.status) {
      axiosInstance.get(`${API}/statement`).then((r) => !stale && setStatement(r.data)).catch(() => !stale && setStatement(null));
    } else setStatement(null);
    return () => {
      stale = true;
    };
  }, [ledger, own, invoices, payments]);

  useEffect(() => {
    if (!order) return undefined;
    let timer;
    let stopped = false;
    const ask = async (left) => {
      const p = await call(axiosInstance.get(`${API}/payments/${encodeURIComponent(order)}`));
      if (stopped || !p) return;
      const waiting = p.status === "INITIATED" && !p.needsAttention;
      setPayment({ ...p, waiting: waiting && left > 0 });
      if (waiting && left > 0) timer = setTimeout(() => ask(left - 1), POLL_MS);
      else load();
    };
    ask(POLLS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [order, load]);

  const pay = async (i) => {
    setPaying(true);
    const p = await call(axiosInstance.post(`${API}/invoices/${i.id}/pay`));
    if (p) sendToGateway(p);
    else setPaying(false);
  };

  const ask = async (body) => {
    const o = await call(axiosInstance.post(`${API}/request`, body), "Request sent");
    if (o) setOwn(o);
  };
  const askCancel = async () => {
    const note = await askReason("End subscription", "We ask the platform administrator to end it. After that your company can only read, print and cancel.", "Send request");
    if (note) ask({ kind: "CANCEL", note });
  };

  const s = own?.subscription;
  const wished = plans.find((p) => String(p.id) === wish.planId);
  const names = own?.featureNames || {};
  const without = Object.entries(s?.features || {}).filter(([c, v]) => c.startsWith("FEATURE_") && v === "false").map(([c]) => names[c]);

  return (
    <Page title="Billing" back="/adminDashboard" loading={loading}>
      {payment && (
        <Alert variant={payment.status === "VERIFIED" ? "success" : payment.status === "FAILED" ? "danger" : "warning"}>
          {payment.status === "VERIFIED" && !payment.needsAttention && `Payment received for invoice ${payment.number}. Thank you.`}
          {payment.status === "FAILED" && "The payment was not completed. Nothing was paid; you can try again."}
          {(payment.status === "INITIATED" || payment.needsAttention) && payment.status !== "FAILED" &&
            (payment.waiting ? "We are checking your payment with CC Avenue. Please do not pay again." : "Your payment is still being checked. Please do not pay again; contact the platform administrator.")}
        </Alert>
      )}
      {!own?.status && <p>{own?.platformCompany ? "This company runs the platform and has no subscription." : "Your company has no subscription."}</p>}
      {own?.status && (
        <>
          {own.status === "READ_ONLY" && <Alert variant="danger">Your account is read-only. If an invoice is overdue, it opens again as soon as that invoice is paid. Otherwise please contact the platform administrator.</Alert>}
          {own.status === "PAST_DUE" && <Alert variant="warning">Your period has ended. Please pay the open invoice to avoid read-only mode.</Alert>}
          <Section title={<>Your plan <StatusBadge status={own.status} /></>}>
            {s && <p>{s.planName}, {period(s.billingPeriod)}.{s.currentPeriodEnd && ` Until ${s.currentPeriodEnd}.`}</p>}
            {Object.entries(own.use || {}).map(([code, used]) => <div key={code}>{names[code]}: {used}{s?.features?.[code] ? ` of ${s.features[code]}` : ""}</div>)}
            {without.length > 0 && <div>Not included: {without.join(", ")}</div>}
          </Section>
          {s && (
            <Section title="Change or end your plan" actions={!s.request && <Button size="sm" variant="outline-danger" onClick={askCancel}>End subscription</Button>}>
              {s.request ? (
                <p className="mb-0">Your request {s.request.event === "REQUEST_CANCEL" ? "to end the subscription" : `for the plan ${s.request.requestedPlanName}`} was sent on {when(s.request.createdAt)}. The platform administrator will decide.</p>
              ) : (
                <Form className="d-flex gap-2 flex-wrap align-items-end" onSubmit={(e) => { e.preventDefault(); ask({ kind: "PLAN", planId: Number(wish.planId), billingPeriod: wish.billingPeriod, note: wish.note }); }}>
                  <Form.Group controlId="wish-plan"><Form.Label className="small mb-0">Plan</Form.Label>
                    <Form.Select size="sm" value={wish.planId} onChange={(e) => setWish({ ...wish, planId: e.target.value })}>
                      <option value="">Choose a plan</option>
                      {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Form.Select></Form.Group>
                  <Form.Group controlId="wish-period"><Form.Label className="small mb-0">Billing</Form.Label>
                    <Form.Select size="sm" value={wish.billingPeriod} onChange={(e) => setWish({ ...wish, billingPeriod: e.target.value })}>
                      <option value="MONTH">Monthly</option><option value="YEAR">Yearly</option>
                    </Form.Select></Form.Group>
                  <Form.Group controlId="wish-note"><Form.Label className="small mb-0">Note</Form.Label>
                    <Form.Control size="sm" maxLength={1000} value={wish.note} onChange={(e) => setWish({ ...wish, note: e.target.value })} /></Form.Group>
                  <Button size="sm" type="submit" disabled={!wished?.prices?.[wish.billingPeriod]}>Ask for this plan</Button>
                  {wished && <span className="small text-muted">{wished.prices?.[wish.billingPeriod] ? `${aed(wished.prices[wish.billingPeriod])} ${period(wish.billingPeriod)}, from the next invoice` : "No price for this billing period"}</span>}
                </Form>
              )}
            </Section>
          )}
          <Section title="Invoices">
            <Table responsive className="mb-0 align-middle">
              <thead><tr><th>Number</th><th>For</th><th>Period</th><th>Due</th><th className="text-end">Total</th><th>Status</th><th /></tr></thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td>{i.number}</td><td>{KIND[i.kind]}</td><td className="text-nowrap">{i.periodStart} to {i.periodEnd}</td><td className={i.overdue ? "text-danger" : ""}>{i.dueDate}</td>
                    <td className="text-end text-nowrap">{aed(i.total)}{Number(i.credited) > 0 && <div className="small text-muted">credited {aed(i.credited)}</div>}</td><td><StatusBadge status={i.status} /></td>
                    <td className="text-end">
                      <Button size="sm" variant="link" onClick={() => openPdf(`${API}/invoices/${i.id}/pdf`)}>PDF</Button>
                      {i.status === "ISSUED" && own.cardPayment && <Button size="sm" disabled={paying || payment?.waiting} onClick={() => pay(i)}>Pay by card</Button>}
                    </td>
                  </tr>
                ))}
                {invoices.length === 0 && <tr><td colSpan={7} className="text-muted">No invoices yet</td></tr>}
              </tbody>
            </Table>
            {!own.cardPayment && invoices.some((i) => i.status === "ISSUED") && <p className="mb-0 mt-2">Card payment is not available. Please contact the platform administrator to pay.</p>}
          </Section>
          {creditNotes.length > 0 && (
            <Section title="Credit notes">
              <Table responsive className="mb-0 align-middle">
                <thead><tr><th>Number</th><th>Invoice</th><th>Reason</th><th>Paid back</th><th className="text-end">Total</th><th /></tr></thead>
                <tbody>
                  {creditNotes.map((n) => (
                    <tr key={n.id}>
                      <td>{n.number}</td><td>{n.invoiceNumber}</td><td>{n.reason}</td><td>{n.refundReference || "–"}</td><td className="text-end text-nowrap">{aed(n.total)}</td>
                      <td className="text-end"><Button size="sm" variant="link" onClick={() => openPdf(`${API}/credit-notes/${n.id}/pdf`)}>PDF</Button></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Section>
          )}
          {statement && (
            <Section title="Account statement">{/* SAAS-LEDGER (R-19) */}
              <Statement data={statement} />
            </Section>
          )}
          {payments.length > 0 && (
            <Section title="Payments">
              <Table responsive className="mb-0 align-middle">
                <thead><tr><th>When</th><th>Invoice</th><th>How</th><th>Reference</th><th className="text-end">Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="text-nowrap">{when(p.createdDate)}</td><td>{p.number}</td><td>{METHOD[p.method]}</td><td>{p.orderId || p.transferReference}</td>
                      <td className="text-end text-nowrap">{aed(p.amount)}</td><td><StatusBadge status={p.needsAttention ? "INITIATED" : p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Section>
          )}
        </>
      )}
    </Page>
  );
}
