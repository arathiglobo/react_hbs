import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Form, Table } from "react-bootstrap";
import { Link } from "react-router-dom";
import axiosInstance from "../../components/AxiosInstance";
import { API, aed, askReason, call, KIND, METHOD, openPdf, Page, Section, StatusBadge, when } from "./saasUi";
import useSaasModule from "../../hooks/useSaasModule"; // SAAS-LEDGER

const thisMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(new Date()).slice(0, 7);

/** Platform administrators: invoices and payments of every company, and whether the two agree. */
export default function SaasBilling() {
  const { ledger } = useSaasModule(); // SAAS-LEDGER: the Ledger link only while hbs.saas.ledger.enabled is on
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [creditNotes, setCreditNotes] = useState([]); // SAAS-CREDIT-NOTE
  const [check, setCheck] = useState(null);
  const [month, setMonth] = useState(thisMonth());
  const [filter, setFilter] = useState({ text: "", invoice: "", payment: "" });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    // const [i, p] = await Promise.all([call(axiosInstance.get(`${API}/invoices`)), call(axiosInstance.get(`${API}/payments`))]);
    const [i, p, n] = await Promise.all([call(axiosInstance.get(`${API}/invoices`)), call(axiosInstance.get(`${API}/payments`)), call(axiosInstance.get(`${API}/credit-notes`))]);
    setCreditNotes(Array.isArray(n) ? n : []);
    setInvoices(Array.isArray(i) ? i : []);
    setPayments(Array.isArray(p) ? p : []);
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    let stale = false;
    setCheck(null);
    if (month) call(axiosInstance.get(`${API}/reconciliation`, { params: { month } })).then((d) => !stale && setCheck(d));
    return () => {
      stale = true;
    };
  }, [month, payments]);

  const act = async (request, done) => {
    setBusy(true);
    await call(request, done);
    await load();
    setBusy(false);
  };
  const closePayment = async (p) => {
    const reason = await askReason("Close this payment", `${p.companyName}, ${p.orderId}: ${p.statusMessage || ""}. Close it only after it was settled with CC Avenue.`, "Close payment");
    if (reason) act(axiosInstance.post(`${API}/payments/${encodeURIComponent(p.orderId)}/close`, { reason }), "Payment closed");
  };

  const text = filter.text.trim().toLowerCase();
  const has = (...values) => values.join(" ").toLowerCase().includes(text);
  const shownInvoices = invoices.filter((i) => has(i.companyName, i.number || "") && (!filter.invoice || (filter.invoice === "OVERDUE" ? i.overdue : i.status === filter.invoice)));
  const shownPayments = payments.filter((p) => has(p.companyName, p.number || "", p.orderId || "", p.transferReference || "") && (!filter.payment || (filter.payment === "ATTENTION" ? p.needsAttention : p.status === filter.payment)));
  const select = (key, label, options) => (
    <Form.Select size="sm" aria-label={label} style={{ width: "auto" }} value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })}>
      <option value="">All</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </Form.Select>
  );

  return (
    <Page title="Billing and payments" back="/saas/companies" loading={loading}
      // actions={<Form.Control size="sm" type="search" aria-label="Search" placeholder="Company, invoice or payment" value={filter.text} onChange={(e) => setFilter({ ...filter, text: e.target.value })} />}>
      actions={(
        <>
          {ledger && <Link className="btn btn-sm btn-outline-primary" to="/saas/ledger">Ledger</Link>}{/* SAAS-LEDGER */}
          <Form.Control size="sm" type="search" aria-label="Search" placeholder="Company, invoice or payment" value={filter.text} onChange={(e) => setFilter({ ...filter, text: e.target.value })} />
        </>
      )}>
      <Section title="Monthly check" actions={<Form.Control size="sm" type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} />}>
        {check && (
          <>
            <p className="mb-1">
              {check.invoices} invoices paid, {aed(check.paidInvoices)} (VAT {aed(check.vat)}). Received by card {aed(check.card)}, by bank transfer {aed(check.transfer)}.
            </p>
            {Number(check.creditNotes) > 0 && <p className="mb-1">{check.creditNotes} credit notes, {aed(check.credited)} (VAT {aed(check.creditedVat)}).</p>}
            {check.differences.length === 0 && <p className="mb-0 text-success">Every paid invoice has one confirmed payment of its total.</p>}
            {check.differences.map((d) => (
              <Alert key={d.invoiceId} variant="danger" className="mb-2">{d.companyName}, {d.number}: invoice {aed(d.total)} ({d.status.toLowerCase()}), received {aed(d.received)} in {d.payments} payments.</Alert>
            ))}
          </>
        )}
      </Section>

      <Section title={`Invoices (${shownInvoices.length})`} actions={select("invoice", "Invoice status", [["DRAFT", "Draft"], ["ISSUED", "To pay"], ["OVERDUE", "Overdue"], ["PAID", "Paid"], ["VOID", "Void"]])}>
        <Table responsive className="mb-0 align-middle">
          <thead><tr><th>Number</th><th>Company</th><th>For</th><th>Period</th><th>Due</th><th className="text-end">VAT</th><th className="text-end">Total</th><th>Status</th><th /></tr></thead>
          <tbody>
            {shownInvoices.map((i) => (
              <tr key={i.id}>
                <td>{i.number || "–"}</td><td><Link to={`/saas/companies/${i.companyProfileId}`}>{i.companyName}</Link></td><td>{KIND[i.kind]}</td>
                <td className="text-nowrap">{i.periodStart} to {i.periodEnd}</td><td className={i.overdue ? "text-danger" : ""}>{i.dueDate || "–"}</td>
                <td className="text-end text-nowrap">{i.status === "DRAFT" ? "–" : aed(i.taxAmount)}</td><td className="text-end text-nowrap">{aed(i.total)}</td><td><StatusBadge status={i.status} /></td>
                <td className="text-end">{i.status !== "DRAFT" && <Button size="sm" variant="link" onClick={() => openPdf(`${API}/invoices/${i.id}/pdf`)}>PDF</Button>}</td>
              </tr>
            ))}
            {shownInvoices.length === 0 && <tr><td colSpan={9} className="text-muted">No invoices found</td></tr>}
          </tbody>
        </Table>
      </Section>

      <Section title={`Payments (${shownPayments.length})`} actions={select("payment", "Payment status", [["INITIATED", "Waiting"], ["VERIFIED", "Received"], ["FAILED", "Not completed"], ["ATTENTION", "Needs attention"]])}>
        <Table responsive className="mb-0 align-middle">
          <thead><tr><th>When</th><th>Company</th><th>Invoice</th><th>How</th><th>Reference</th><th className="text-end">Amount</th><th>Status</th><th /></tr></thead>
          <tbody>
            {shownPayments.map((p) => (
              <tr key={p.id}>
                <td className="text-nowrap">{when(p.createdDate)}</td><td><Link to={`/saas/companies/${p.companyProfileId}`}>{p.companyName}</Link></td><td>{p.number}</td><td>{METHOD[p.method]}</td>
                <td>{p.orderId || p.transferReference}{p.statusMessage && <div className="small text-muted">{p.statusMessage}</div>}</td>
                <td className="text-end text-nowrap">{aed(p.amount)}</td>
                <td><StatusBadge status={p.needsAttention ? "ATTENTION" : p.status} /></td>
                <td className="text-end text-nowrap">
                  {p.status === "INITIATED" && <Button size="sm" variant="link" disabled={busy} onClick={() => act(axiosInstance.post(`${API}/payments/${encodeURIComponent(p.orderId)}/check`), "Checked")}>Check now</Button>}
                  {p.needsAttention && <Button size="sm" variant="link" className="text-danger" disabled={busy} onClick={() => closePayment(p)}>Close</Button>}
                </td>
              </tr>
            ))}
            {shownPayments.length === 0 && <tr><td colSpan={8} className="text-muted">No payments found</td></tr>}
          </tbody>
        </Table>
      </Section>
      {creditNotes.length > 0 && (
        <Section title={`Credit notes (${creditNotes.length})`}>
          <Table responsive className="mb-0 align-middle">
            <thead><tr><th>Number</th><th>Company</th><th>Invoice</th><th>Reason</th><th>Paid back</th><th className="text-end">VAT</th><th className="text-end">Total</th><th /></tr></thead>
            <tbody>
              {creditNotes.filter((n) => has(n.companyName, n.number, n.invoiceNumber)).map((n) => (
                <tr key={n.id}>
                  <td>{n.number}</td><td><Link to={`/saas/companies/${n.companyProfileId}`}>{n.companyName}</Link></td><td>{n.invoiceNumber}</td><td>{n.reason}</td><td>{n.refundReference || "–"}</td>
                  <td className="text-end text-nowrap">{aed(n.taxAmount)}</td><td className="text-end text-nowrap">{aed(n.total)}</td>
                  <td className="text-end"><Button size="sm" variant="link" onClick={() => openPdf(`${API}/credit-notes/${n.id}/pdf`)}>PDF</Button></td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Section>
      )}
    </Page>
  );
}
