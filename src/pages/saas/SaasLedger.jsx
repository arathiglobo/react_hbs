import React, { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Form, Table } from "react-bootstrap";
import { Link } from "react-router-dom";
import Swal from "sweetalert2";
import axiosInstance from "../../components/AxiosInstance";
import { API, aed, call, download, Page, Section, Statement, when } from "./saasUi";
import { getUserRole } from "../../utils/authSession";

// SAAS-LEDGER (R-19): the platform's double-entry ledger of subscription billing.
const L = `${API}/ledger`;
const SOURCE = { INVOICE: "Invoice", PAYMENT: "Payment", CREDIT_NOTE: "Credit note", REFUND: "Refund", SETTLEMENT: "Settlement" };
const PURPOSE = { ISSUED: "issued", VOIDED: "voided", RECEIVED: "received", OVERPAID: "not needed", REFUNDED: "paid back", SETTLED: "settled" };
const TYPE = { ASSET: "Asset", LIABILITY: "Liability", REVENUE: "Revenue", CONTRA_REVENUE: "Contra-revenue", EXPENSE: "Expense" };
const ACCOUNT = {
  TENANT_RECEIVABLE: "Tenant receivable", GATEWAY_CLEARING_CCAVENUE: "Gateway clearing (CC Avenue)", BANK: "Bank", SUBSCRIPTION_REVENUE: "Subscription revenue",
  COMMISSION_REVENUE: "Commission revenue", DISCOUNTS: "Discounts", TAX_PAYABLE: "Tax payable (VAT)", PARTNER_PAYABLE: "Partner/referral payable",
  TENANT_CREDIT: "Tenant credit balance", GATEWAY_FEES: "Gateway fees",
};
const uaeToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(new Date());
// SAAS-LEDGER-L2 (owner decision L-2): where the money of a refund came from
const PAID_FROM = { BANK: "From the bank", CCAVENUE: "Taken by CC Avenue from its next payout" };
// SAAS-LEDGER-L6 (owner decision L-6): only a super admin closes a month or enters the accountant's codes; the server checks it too
const isSuperAdmin = () => getUserRole().split(",").some((r) => r.trim().toLowerCase() === "super_admin");
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const plural = (n, one, many) => `${n} ${Number(n) === 1 ? one : many}`;

/** Asks for several values in one dialog. Resolves to the values, or null when cancelled. */
async function askForm(title, fields, confirm) {
  const res = await Swal.fire({
    title,
    // html: fields.map((f) => `<label class="d-block text-start small mt-2" for="lf-${f.name}">${f.label}</label>`
    //   + `<input id="lf-${f.name}" class="form-control" type="${f.type || "text"}" value="${f.value || ""}" ${f.step ? `step="${f.step}"` : ""} ${f.max ? `max="${f.max}"` : ""}>`).join(""),
    // SAAS-LEDGER-L1/L2: a field with options is a choice list
    html: fields.map((f) => `<label class="d-block text-start small mt-2" for="lf-${f.name}">${f.label}</label>`
      + (f.options
        ? `<select id="lf-${f.name}" class="form-select">${Object.entries(f.options).map(([v, l]) => `<option value="${esc(v)}"${v === f.value ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`
        : `<input id="lf-${f.name}" class="form-control" type="${f.type || "text"}" value="${esc(f.value)}" ${f.step ? `step="${f.step}"` : ""} ${f.max ? `max="${f.max}"` : ""}>`)).join(""),
    showCancelButton: true,
    confirmButtonText: confirm,
    focusConfirm: false,
    preConfirm: () => {
      const out = {};
      for (const f of fields) {
        const v = document.getElementById(`lf-${f.name}`).value.trim();
        if (f.required && !v) {
          Swal.showValidationMessage(`Please enter ${f.label.toLowerCase()}.`);
          return false;
        }
        out[f.name] = v || null;
      }
      return out;
    },
  });
  return res.isConfirmed ? res.value : null;
}

/** Platform administrators: trial balance, company balances, journal, checks, settlements, refunds and closed months. */
export default function SaasLedger() {
  const [checks, setChecks] = useState(null);
  const [trial, setTrial] = useState(null);
  const [balances, setBalances] = useState([]);
  const [journal, setJournal] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [accounts, setAccounts] = useState([]); // SAAS-LEDGER-L1
  const [until, setUntil] = useState("");
  const [filter, setFilter] = useState({ company: "", from: "", to: "", source: "" });
  const [statement, setStatement] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    // const [c, b, s, r, p] = await Promise.all([call(axiosInstance.get(`${L}/checks`)), call(axiosInstance.get(`${L}/balances`)), call(axiosInstance.get(`${L}/settlements`)),
    //   call(axiosInstance.get(`${L}/refunds`)), call(axiosInstance.get(`${L}/periods`))]);
    const [c, b, s, r, p, a] = await Promise.all([call(axiosInstance.get(`${L}/checks`)), call(axiosInstance.get(`${L}/balances`)), call(axiosInstance.get(`${L}/settlements`)),
      call(axiosInstance.get(`${L}/refunds`)), call(axiosInstance.get(`${L}/periods`)), call(axiosInstance.get(`${L}/accounts`))]); // SAAS-LEDGER-L1: and the accounts
    setAccounts(Array.isArray(a) ? a : []);
    setChecks(c);
    setBalances(Array.isArray(b) ? b : []);
    setSettlements(Array.isArray(s) ? s : []);
    setRefunds(Array.isArray(r) ? r : []);
    setPeriods(Array.isArray(p) ? p : []);
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    let stale = false;
    call(axiosInstance.get(`${L}/trial-balance`, { params: until ? { until } : {} })).then((t) => !stale && setTrial(t));
    return () => {
      stale = true;
    };
  }, [until, checks]);
  const params = Object.fromEntries(Object.entries(filter).filter(([, v]) => v));
  const filterKey = JSON.stringify(params);
  useEffect(() => {
    let stale = false;
    call(axiosInstance.get(`${L}/journal`, { params: JSON.parse(filterKey) })).then((j) => !stale && setJournal(Array.isArray(j) ? j : []));
    return () => {
      stale = true;
    };
  }, [filterKey, checks]);

  const act = async (request, done) => {
    setBusy(true);
    const ok = await call(request, done);
    await load();
    setBusy(false);
    return ok;
  };
  const showStatement = async (b) => {
    const data = await call(axiosInstance.get(`${L}/statement/${b.companyProfileId}`));
    if (data) setStatement({ company: b.companyName, data });
  };
  const backfill = async () => {
    const r = await act(axiosInstance.post(`${L}/backfill`));
    if (r) Swal.fire({ title: "Missing entries", text: `${plural(r.posted, "entry", "entries")} posted.${r.failed.length ? ` Not posted: ${r.failed.join("; ")}` : ""}`, icon: r.failed.length ? "warning" : "success" });
  };
  const settle = async () => {
    const v = await askForm("Record a CC Avenue settlement", [
      { name: "reference", label: "Settlement reference", required: true },
      { name: "settledDate", label: "Day the money reached the bank", type: "date", value: uaeToday(), max: uaeToday(), required: true },
      { name: "gross", label: "Gross amount (AED)", type: "number", step: "0.01", required: true },
      { name: "fees", label: "Fees (AED)", type: "number", step: "0.01", value: "0" },
      { name: "note", label: "Note" },
    ], "Record settlement");
    if (v) act(axiosInstance.post(`${L}/settlements`, { ...v, gross: Number(v.gross), fees: v.fees ? Number(v.fees) : 0 }), "Settlement recorded");
  };
  const refund = async (item) => {
    const v = await askForm(`Record the refund of ${item.document}`, [
      { name: "reference", label: "Refund reference", required: true },
      { name: "paidDate", label: "Day the money was paid back", type: "date", value: uaeToday(), max: uaeToday(), required: true },
      { name: "reason", label: "Reason", required: true },
      { name: "paidFrom", label: "Paid from", options: PAID_FROM, value: "BANK" }, // SAAS-LEDGER-L2
    ], `Record refund of ${aed(item.amount)}`);
    if (v) act(axiosInstance.post(`${L}/refunds`, { ...v, ...(item.kind === "CREDIT_NOTE" ? { creditNoteId: item.creditNoteId } : { orderId: item.orderId }) }), "Refund recorded");
  };
  const closeMonth = async () => {
    const v = await askForm("Close a month", [{ name: "month", label: "Month", type: "month", required: true }, { name: "note", label: "Note" }], "Close month");
    if (!v) return;
    const sure = await Swal.fire({ title: `Close ${v.month}?`, text: "This cannot be undone. Anything recorded for this month later counts on the day it is recorded, as an adjustment.",
      icon: "warning", showCancelButton: true, confirmButtonText: "Close month" });
    if (sure.isConfirmed) act(axiosInstance.post(`${L}/periods`, v), "Month closed");
  };
  // SAAS-LEDGER-L1 (owner decision L-1): one line of the accountant's approved mapping sheet
  const mapAccount = async () => {
    const v = await askForm("Accountant's code of an account", [
      { name: "account", label: "Account", options: Object.fromEntries(accounts.map((x) => [x.code, x.name])), value: accounts[0]?.code },
      { name: "accountantCode", label: "Accountant's code", required: true },
      { name: "accountantName", label: "Accountant's name of the account" },
      { name: "approvedBy", label: "Who approved the mapping sheet", required: true },
    ], "Save code");
    if (v) act(axiosInstance.post(`${L}/account-map`, v), "Code saved");
  };
  const superAdmin = isSuperAdmin();

  const problems = checks && [
    ...checks.unbalancedEntries.map((e) => `Entry ${e.id} (${e.description}) does not balance.`),
    ...checks.numbers.filter((n) => n.gap).map((n) => `${n.series}: ${n.numbersGiven} numbers given, ${n.documents} documents.`),
    ...checks.balancesDisagree.map((b) => `${b.companyName}: the ledger and the documents differ.`),
    ...(checks.trialBalanced ? [] : ["The trial balance does not balance."]),
  ];

  return (
    <Page title="Ledger" back="/saas/billing" loading={loading}
      actions={<Button size="sm" variant="outline-primary" onClick={() => download(`${L}/journal/export`, { from: filter.from || undefined, to: filter.to || undefined }, "saas-ledger.csv")}>Export journal</Button>}>
      {checks && (
        <Section title={<>Checks {checks.inOrder ? <Badge bg="success">In order</Badge> : <Badge bg="danger">Needs attention</Badge>}</>}>
          {checks.inOrder && <p className="mb-2 text-success">Every entry balances, every fact is posted, no number is missing and every company agrees with its documents.</p>}
          {problems.map((p) => <Alert key={p} variant="danger" className="mb-2">{p}</Alert>)}
          {checks.missing.length > 0 && (
            <Alert variant="warning" className="mb-2">
              {plural(checks.missing.length, "fact has", "facts have")} no entry yet: {checks.missing.map((m) => `${m.what} ${m.document || m.id}${m.companyName ? ` (${m.companyName})` : ""}`).join(", ")}.
              <div className="mt-2"><Button size="sm" disabled={busy} onClick={backfill}>Post missing entries</Button></div>
            </Alert>
          )}
          <p className="mb-1">Card money at CC Avenue, not settled yet: {aed(checks.cardMoneyNotSettled)}.{" "}
            {Number(checks.adjustments) > 0 && `${plural(checks.adjustments, "entry counts", "entries count")} in a later month (closed month). `}
            {Number(checks.latePostings) > 0 && `${plural(checks.latePostings, "entry was", "entries were")} posted after the fact.`}</p>
          {checks.unmatchedPayments.length > 0 && (
            <>
              <h2 className="h6 mt-3">Card payments for a person to check</h2>
              <Table responsive size="sm" className="mb-2 align-middle">
                <thead><tr><th>Order</th><th>Company</th><th>Invoice</th><th className="text-end">Amount</th><th>In the ledger</th><th>Note</th></tr></thead>
                <tbody>
                  {checks.unmatchedPayments.map((p) => (
                    <tr key={p.id}>
                      <td>{p.orderId}</td><td>{p.companyName}</td><td>{p.number}</td><td className="text-end text-nowrap">{aed(p.amount)}</td>
                      <td>{p.posted ? "Posted" : <span className="text-danger">Not posted: the amount is not clear</span>}</td><td className="small text-muted">{p.statusMessage}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </>
          )}
          {checks.toRefund.length > 0 && (
            <>
              <h2 className="h6 mt-3">Owed back to companies</h2>
              <Table responsive size="sm" className="mb-0 align-middle">
                <thead><tr><th>Company</th><th>What</th><th className="text-end">Amount</th><th /></tr></thead>
                <tbody>
                  {checks.toRefund.map((t) => (
                    <tr key={`${t.kind}-${t.document}`}>
                      <td>{t.companyName}</td><td>{t.kind === "CREDIT_NOTE" ? `Credit note ${t.document}` : `Card payment ${t.document} not needed by its invoice`}</td>
                      <td className="text-end text-nowrap">{aed(t.amount)}</td>
                      <td className="text-end"><Button size="sm" variant="link" disabled={busy} onClick={() => refund(t)}>Record refund</Button></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </>
          )}
        </Section>
      )}

      <Section title="Trial balance" actions={<Form.Control size="sm" type="date" aria-label="Until" value={until} max={uaeToday()} onChange={(e) => setUntil(e.target.value)} />}>
        {trial && (
          <Table responsive size="sm" className="mb-0 align-middle">
            {/* <thead><tr><th>Account</th><th>Type</th><th className="text-end">Debit</th><th className="text-end">Credit</th><th className="text-end">Balance</th></tr></thead> */}
            <thead><tr><th>Account</th><th>Accountant's code</th><th>Type</th><th className="text-end">Debit</th><th className="text-end">Credit</th><th className="text-end">Balance</th></tr></thead>
            <tbody>
              {trial.accounts.map((a) => (
                <tr key={a.code} className={a.inUse ? "" : "text-muted"}>
                  {/* <td>{a.name}{!a.inUse && <span className="small"> (not used yet)</span>}</td><td>{TYPE[a.type]}</td> */}
                  <td>{a.name}{!a.inUse && <span className="small"> (not used yet)</span>}</td><td>{a.accountantCode || <span className="text-muted">–</span>}</td><td>{TYPE[a.type]}</td>
                  <td className="text-end text-nowrap">{aed(a.debit)}</td><td className="text-end text-nowrap">{aed(a.credit)}</td>
                  <td className="text-end text-nowrap">{Number(a.balance) < 0 ? `${aed(-a.balance)} Cr` : `${aed(a.balance)} Dr`}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="fw-semibold"><td colSpan={3}>Total until {trial.until} {trial.balanced ? <Badge bg="success">Balanced</Badge> : <Badge bg="danger">Not balanced</Badge>}</td>
              <td className="text-end text-nowrap">{aed(trial.debit)}</td><td className="text-end text-nowrap">{aed(trial.credit)}</td><td /></tr></tfoot>
          </Table>
        )}
      </Section>

      <Section title="Company balances">
        <Table responsive size="sm" className="mb-0 align-middle">
          <thead><tr><th>Company</th><th className="text-end">Owes</th><th className="text-end">Owed back</th><th className="text-end">From its documents</th><th /><th /></tr></thead>
          <tbody>
            {balances.map((b) => (
              <tr key={b.companyProfileId}>
                <td><Link to={`/saas/companies/${b.companyProfileId}`}>{b.companyName}</Link></td>
                <td className="text-end text-nowrap">{aed(b.receivable)}</td><td className="text-end text-nowrap">{aed(b.creditBalance)}</td>
                <td className="text-end text-nowrap">{aed(b.documentsReceivable)} / {aed(b.documentsCredit)}</td>
                <td>{b.agrees ? <Badge bg="success">Agrees</Badge> : <Badge bg="danger">Differs</Badge>}</td>
                <td className="text-end"><Button size="sm" variant="link" onClick={() => showStatement(b)}>Statement</Button></td>
              </tr>
            ))}
            {balances.length === 0 && <tr><td colSpan={6} className="text-muted">No company has been invoiced yet</td></tr>}
          </tbody>
        </Table>
      </Section>
      {statement && (
        <Section title={`Statement: ${statement.company}`} actions={<Button size="sm" variant="link" onClick={() => setStatement(null)}>Close</Button>}>
          <Statement data={statement.data} />
        </Section>
      )}

      <Section title={`Journal (${journal.length})`}
        actions={(
          <>
            <Form.Select size="sm" aria-label="Company" style={{ width: "auto" }} value={filter.company} onChange={(e) => setFilter({ ...filter, company: e.target.value })}>
              <option value="">Every company</option>
              {balances.map((b) => <option key={b.companyProfileId} value={b.companyProfileId}>{b.companyName}</option>)}
            </Form.Select>
            <Form.Select size="sm" aria-label="Kind" style={{ width: "auto" }} value={filter.source} onChange={(e) => setFilter({ ...filter, source: e.target.value })}>
              <option value="">Every kind</option>
              {Object.entries(SOURCE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Form.Select>
            <Form.Control size="sm" type="date" aria-label="From" style={{ width: "auto" }} value={filter.from} onChange={(e) => setFilter({ ...filter, from: e.target.value })} />
            <Form.Control size="sm" type="date" aria-label="To" style={{ width: "auto" }} value={filter.to} onChange={(e) => setFilter({ ...filter, to: e.target.value })} />
          </>
        )}>
        <Table responsive size="sm" className="mb-0 align-middle">
          <thead><tr><th>No.</th><th>Date</th><th>What</th><th>Company</th><th>Account</th><th className="text-end">Debit</th><th className="text-end">Credit</th><th>Posted</th></tr></thead>
          <tbody>
            {journal.map((e) => e.lines.map((l, n) => (
              <tr key={`${e.id}-${n}`} className={n === 0 ? "border-top" : ""}>
                {n === 0 && (
                  <>
                    <td rowSpan={e.lines.length}>{e.id}</td>
                    <td rowSpan={e.lines.length} className="text-nowrap">{e.entryDate}{e.adjustment && <div className="small text-muted">happened {e.factDate}</div>}</td>
                    <td rowSpan={e.lines.length}>{SOURCE[e.sourceType]} {PURPOSE[e.purpose]}<div className="small text-muted">{e.description}</div></td>
                    <td rowSpan={e.lines.length}>{e.companyName || "Platform"}</td>
                  </>
                )}
                <td>{ACCOUNT[l.account] || l.account}</td>
                <td className="text-end text-nowrap">{Number(l.debit) > 0 ? aed(l.debit) : ""}</td><td className="text-end text-nowrap">{Number(l.credit) > 0 ? aed(l.credit) : ""}</td>
                {n === 0 && (
                  <td rowSpan={e.lines.length} className="small text-nowrap">{e.postedBy}<div className="text-muted">{when(e.postedAt)}</div>
                    {e.late && <Badge bg="secondary">posted later</Badge>} {e.adjustment && <Badge bg="warning" text="dark">adjustment</Badge>}</td>
                )}
              </tr>
            )))}
            {journal.length === 0 && <tr><td colSpan={8} className="text-muted">No entries found</td></tr>}
          </tbody>
        </Table>
      </Section>

      <Section title={`CC Avenue settlements (${settlements.length})`} actions={<Button size="sm" disabled={busy} onClick={settle}>Record settlement</Button>}>
        <Table responsive size="sm" className="mb-0 align-middle">
          <thead><tr><th>Day</th><th>Reference</th><th className="text-end">Gross</th><th className="text-end">Fees</th><th className="text-end">Net to the bank</th><th>Note</th><th>By</th></tr></thead>
          <tbody>
            {settlements.map((s) => (
              <tr key={s.id}>
                <td className="text-nowrap">{s.settledDate}</td><td>{s.reference}</td><td className="text-end text-nowrap">{aed(s.gross)}</td><td className="text-end text-nowrap">{aed(s.fees)}</td>
                <td className="text-end text-nowrap">{aed(s.net)}</td><td>{s.note || "–"}</td><td className="small">{s.createdBy}</td>
              </tr>
            ))}
            {settlements.length === 0 && <tr><td colSpan={7} className="text-muted">No settlement recorded yet</td></tr>}
          </tbody>
        </Table>
      </Section>

      <Section title={`Refunds (${refunds.length})`}>
        <Table responsive size="sm" className="mb-0 align-middle">
          {/* <thead><tr><th>Day</th><th>Company</th><th>Of</th><th>Reference</th><th>Reason</th><th className="text-end">Amount</th><th>By</th></tr></thead> */}
          <thead><tr><th>Day</th><th>Company</th><th>Of</th><th>Reference</th><th>Paid from</th><th>Reason</th><th className="text-end">Amount</th><th>By</th></tr></thead>
          <tbody>
            {refunds.map((r) => (
              <tr key={r.id}>
                <td className="text-nowrap">{r.paidDate}</td><td>{r.companyName}</td><td>{r.creditNote ? `Credit note ${r.creditNote}` : `Card payment ${r.orderId}`}</td>
                {/* <td>{r.reference}</td><td>{r.reason}</td><td className="text-end text-nowrap">{aed(r.amount)}</td><td className="small">{r.createdBy}</td> */}
                <td>{r.reference}</td><td>{PAID_FROM[r.paidFrom] || PAID_FROM.BANK}</td><td>{r.reason}</td><td className="text-end text-nowrap">{aed(r.amount)}</td><td className="small">{r.createdBy}</td>
              </tr>
            ))}
            {refunds.length === 0 && <tr><td colSpan={8} className="text-muted">No refund recorded yet. A credit note with a refund reference counts as paid back.</td></tr>}
          </tbody>
        </Table>
      </Section>

      {/* <Section title="Closed months" actions={<Button size="sm" variant="outline-danger" disabled={busy} onClick={closeMonth}>Close a month</Button>}> */}
      <Section title="Closed months" actions={superAdmin && <Button size="sm" variant="outline-danger" disabled={busy} onClick={closeMonth}>Close a month</Button>}>
        {!superAdmin && <p className="small text-muted">Only a super admin can close a month.</p>}
        {periods.length === 0 && <p className="mb-0 text-muted">No month is closed.</p>}
        {periods.map((p) => <div key={p.month}>{p.month}: closed by {p.closedBy}, {when(p.closedAt)}{p.note ? ` (${p.note})` : ""}</div>)}
      </Section>

      {/* SAAS-LEDGER-L1 (owner decision L-1): the accountant's own codes, from the approved mapping sheet; no entry changes */}
      <Section title="Accountant's account codes" actions={superAdmin && accounts.length > 0 && <Button size="sm" variant="outline-primary" disabled={busy} onClick={mapAccount}>Enter a code</Button>}>
        <p className="small text-muted">From the accountant's filled and approved mapping sheet. A newer code replaces the older one in the reports and the export; both are kept.</p>
        <Table responsive size="sm" className="mb-0 align-middle">
          <thead><tr><th>Account</th><th>Accountant's code</th><th>Accountant's name</th></tr></thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.code}><td>{a.name}</td><td>{a.accountantCode || <span className="text-muted">not entered yet</span>}</td><td>{a.accountantName || "–"}</td></tr>
            ))}
          </tbody>
        </Table>
      </Section>
    </Page>
  );
}
