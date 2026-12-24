import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Form, Table } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";
import axiosInstance from "../../components/AxiosInstance";
import { API, aed, askReason, call, Page, Section, StatusBadge, STATUS } from "./saasUi";
import useSaasModule from "../../hooks/useSaasModule"; // SAAS-LEDGER

/** Platform administrators: every company with its plan, use and open amounts. */
export default function SaasCompanies() {
  const navigate = useNavigate();
  const { ledger } = useSaasModule(); // SAAS-LEDGER: the Ledger button only while hbs.saas.ledger.enabled is on
  const [dash, setDash] = useState(null);
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [d, c] = await Promise.all([call(axiosInstance.get(`${API}/dashboard`)), call(axiosInstance.get(`${API}/companies`))]);
    setDash(d);
    setRows(Array.isArray(c) ? c : []);
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const closePayment = async (p) => {
    const reason = await askReason("Close this payment", `${p.companyName}, ${p.orderId}: ${p.statusMessage || ""}. Close it only after it was settled with CC Avenue.`, "Close payment");
    if (reason && (await call(axiosInstance.post(`${API}/payments/${encodeURIComponent(p.orderId)}/close`, { reason }), "Payment closed"))) load();
  };

  const wanted = search.trim().toLowerCase();
  const shown = rows.filter((r) => `${r.companyName} ${r.companyCode || ""}`.toLowerCase().includes(wanted));
  const tiles = dash && [
    ["Companies", dash.companies],
    ...Object.entries(dash.byStatus || {}).filter(([s]) => STATUS[s]).map(([s, n]) => [STATUS[s][0], n]),
    ["Paid this month", aed(dash.paidThisMonth)],
    ["Open invoices", aed(dash.openAmount)],
    ["Overdue amount", aed(dash.overdueAmount)],
  ];

  return (
    <Page
      title="Companies and subscriptions"
      back="/superAdminDashboard"
      loading={loading}
      actions={
        <>
          <Button size="sm" variant="outline-primary" onClick={() => navigate("/saas/plans")}>Plans</Button>
          <Button size="sm" variant="outline-primary" onClick={() => navigate("/saas/billing")}>Billing and payments</Button>
          {ledger && <Button size="sm" variant="outline-primary" onClick={() => navigate("/saas/ledger")}>Ledger</Button>}
          <Button size="sm" variant="outline-primary" onClick={() => navigate("/saas/settings")}>Settings</Button>
          <Button size="sm" variant="outline-primary" onClick={() => navigate("/super-admin/admins")}>Company admins</Button>
          <Button size="sm" onClick={() => navigate("/saas/companies/new")}>Add company</Button>
        </>
      }
    >
      {dash?.missingSettings?.length > 0 && (
        <Alert variant="warning">
          {dash.missingSettings.length} billing settings are not filled in yet, so some steps are refused. <Link to="/saas/settings">Open settings</Link>
        </Alert>
      )}
      {dash?.requests?.map((r) => (
        <Alert key={r.companyId} variant="info">
          <Link to={`/saas/companies/${r.companyId}`}>{r.companyName}</Link> {r.event === "REQUEST_CANCEL" ? "asks to end its subscription." : `asks for the plan ${r.requestedPlanName}.`}
        </Alert>
      ))}
      {dash?.endingSoon?.length > 0 && (
        <Alert variant="secondary">
          Ending within 14 days: {dash.endingSoon.map((c, n) => <React.Fragment key={c.id}>{n > 0 && ", "}<Link to={`/saas/companies/${c.id}`}>{c.companyName}</Link> ({c.currentPeriodEnd})</React.Fragment>)}
        </Alert>
      )}
      {dash?.paymentsNeedingAttention?.map((p) => (
        <Alert key={p.orderId} variant="danger" className="d-flex align-items-center gap-2">
          <span>{p.companyName}: card payment {p.orderId} ({aed(p.amount)}) needs attention. {p.statusMessage}</span>
          <Button size="sm" variant="outline-danger" className="ms-auto" onClick={() => closePayment(p)}>Close</Button>
        </Alert>
      ))}
      {tiles && (
        <div className="d-flex flex-wrap gap-2 mb-3">
          {tiles.map(([label, value]) => (
            <div key={label} className="bg-white border rounded px-3 py-2">
              <div className="small text-muted">{label}</div>
              <div className="fw-semibold">{value}</div>
            </div>
          ))}
        </div>
      )}
      <Section
        title="Companies"
        actions={<Form.Control size="sm" type="search" aria-label="Search company" placeholder="Search company" value={search} onChange={(e) => setSearch(e.target.value)} />}
      >
        <Table responsive hover className="mb-0 align-middle">
          <thead>
            <tr>
              <th>Company</th><th>Plan</th><th>Status</th><th>Until</th><th className="text-end">Logins</th><th className="text-end">Agents</th>
              <th className="text-end">Bookings this month</th><th className="text-end">To pay</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/saas/companies/${c.id}`}>{c.companyName}</Link><div className="small text-muted">{c.companyCode}</div></td>
                <td>{c.planName || "–"}</td>
                <td><StatusBadge status={c.platformCompany ? null : c.status} none={c.platformCompany ? "Runs the platform" : undefined} /></td>
                <td className="text-nowrap">{c.currentPeriodEnd || "–"}</td>
                <td className="text-end">{c.users}</td>
                <td className="text-end">{c.agents}</td>
                <td className="text-end">{c.bookingsThisMonth}</td>
                <td className={`text-end text-nowrap ${Number(c.overdueAmount) > 0 ? "text-danger" : ""}`}>{aed(c.openAmount)}</td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={8} className="text-center text-muted">No company found</td></tr>}
          </tbody>
        </Table>
      </Section>
    </Page>
  );
}
