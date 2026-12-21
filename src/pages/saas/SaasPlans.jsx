import React, { useCallback, useEffect, useState } from "react";
import { Button, Form, Modal, Table } from "react-bootstrap";
import axiosInstance from "../../components/AxiosInstance";
import { API, aed, askValue, call, Page, period, Section, StatusBadge } from "./saasUi";

const EMPTY = { code: "", name: "", description: "", visibility: "PUBLIC", companyProfileId: "", features: {} };
const isProduct = (code) => code.startsWith("FEATURE_");

/** Plans: what they cost, how much they include and which products. */
export default function SaasPlans() {
  const [plans, setPlans] = useState([]);
  const [names, setNames] = useState({});
  const [companies, setCompanies] = useState([]);
  const [form, setForm] = useState(null);
  const [price, setPrice] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const d = await call(axiosInstance.get(`${API}/plans`));
    setPlans(d?.plans || []);
    setNames(d?.featureNames || {});
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
    call(axiosInstance.get(`${API}/companies`)).then((c) => setCompanies(c || []));
  }, [load]);

  const feature = (code, value) => setForm((f) => ({ ...f, features: { ...f.features, [code]: value } }));

  const savePlan = async (e) => {
    e.preventDefault();
    const body = { ...form, companyProfileId: form.visibility === "PRIVATE" ? Number(form.companyProfileId) || null : null };
    const request = form.id ? axiosInstance.put(`${API}/plans/${form.id}`, body) : axiosInstance.post(`${API}/plans`, body);
    if (await call(request, "Plan saved")) {
      setForm(null);
      load();
    }
  };
  const savePrice = async (e) => {
    e.preventDefault();
    const body = { billingPeriod: price.billingPeriod, amount: price.amount, validFrom: price.validFrom || null };
    if (await call(axiosInstance.post(`${API}/plans/${price.planId}/prices`, body), "Price added")) {
      setPrice(null);
      load();
    }
  };
  const act = async (plan, action, title, text) => {
    if (await askValue(title, { text, confirmButtonText: title })) {
      if (await call(axiosInstance.post(`${API}/plans/${plan.id}/${action}`), "Done")) load();
    }
  };

  const codes = Object.keys(names);
  const included = (p) => {
    const limits = codes.filter((c) => !isProduct(c) && p.features[c]).map((c) => `${names[c]}: ${p.features[c]}`);
    const without = codes.filter((c) => isProduct(c) && p.features[c] === "false").map((c) => names[c]);
    return [...limits, ...(without.length ? [`Without: ${without.join(", ")}`] : [])];
  };

  return (
    <Page title="Subscription plans" back="/saas/companies" loading={loading} actions={<Button size="sm" onClick={() => setForm(EMPTY)}>New plan</Button>}>
      {plans.length === 0 && <p className="text-muted">No plans yet. Create one, add a price, then publish it.</p>}
      {plans.map((p) => (
        <Section
          key={p.id}
          title={<>{p.name} <span className="text-muted fw-normal">{p.code}</span> <StatusBadge status={p.status} /></>}
          actions={
            <>
              {p.status === "DRAFT" && <Button size="sm" variant="outline-primary" onClick={() => setForm({ ...EMPTY, ...p, companyProfileId: p.companyProfileId || "" })}>Edit</Button>}
              {p.status !== "ARCHIVED" && <Button size="sm" variant="outline-primary" onClick={() => setPrice({ planId: p.id, billingPeriod: "MONTH", amount: "", validFrom: "" })}>Add price</Button>}
              {p.status === "DRAFT" && <Button size="sm" onClick={() => act(p, "publish", "Publish", "After publishing, limits and products of this plan cannot be changed.")}>Publish</Button>}
              {p.status !== "ARCHIVED" && <Button size="sm" variant="outline-danger" onClick={() => act(p, "archive", "Archive", "No new company can get this plan. Companies that have it keep it.")}>Archive</Button>}
            </>
          }
        >
          {p.description && <p>{p.description}</p>}
          <p className="mb-2">
            {p.visibility === "PRIVATE" ? `Only for ${p.companyName}. ` : ""}
            {p.subscribers} {p.subscribers === 1 ? "company" : "companies"} on this plan.
          </p>
          {included(p).map((l) => <div key={l}>{l}</div>)}
          {included(p).length === 0 && <div className="text-muted">No limits, all products, no commission.</div>}
          <Table size="sm" className="mt-3 mb-0" style={{ maxWidth: 560 }}>
            <thead><tr><th>Price</th><th className="text-end">Amount</th><th>From</th><th>To</th></tr></thead>
            <tbody>
              {p.prices.map((x) => (
                <tr key={x.id}><td>{period(x.billingPeriod)}</td><td className="text-end text-nowrap">{aed(x.amount)}</td><td>{x.validFrom}</td><td>{x.validTo || "–"}</td></tr>
              ))}
              {p.prices.length === 0 && <tr><td colSpan={4} className="text-muted">No price yet</td></tr>}
            </tbody>
          </Table>
        </Section>
      ))}

      <Modal show={!!form} onHide={() => setForm(null)} size="lg">
        {form && (
          <Form onSubmit={savePlan}>
            <Modal.Header closeButton><Modal.Title className="h6">{form.id ? "Edit plan" : "New plan"}</Modal.Title></Modal.Header>
            <Modal.Body>
              <div className="row g-3">
                <Form.Group className="col-md-4" controlId="plan-code"><Form.Label>Code</Form.Label>
                  <Form.Control required maxLength={30} disabled={!!form.id} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-8" controlId="plan-name"><Form.Label>Name</Form.Label>
                  <Form.Control required maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Form.Group>
                <Form.Group className="col-12" controlId="plan-text"><Form.Label>Description</Form.Label>
                  <Form.Control as="textarea" rows={2} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Form.Group>
                <Form.Group className="col-md-6" controlId="plan-for"><Form.Label>Offered to</Form.Label>
                  <Form.Select value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })}>
                    <option value="PUBLIC">Every company</option><option value="PRIVATE">One company</option>
                  </Form.Select></Form.Group>
                {form.visibility === "PRIVATE" && (
                  <Form.Group className="col-md-6" controlId="plan-company"><Form.Label>Company</Form.Label>
                    <Form.Select required value={form.companyProfileId} onChange={(e) => setForm({ ...form, companyProfileId: e.target.value })}>
                      <option value="">Choose</option>
                      {companies.filter((c) => !c.platformCompany).map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
                    </Form.Select></Form.Group>
                )}
                {codes.filter((c) => !isProduct(c)).map((c) => (
                  <Form.Group className="col-md-6" key={c} controlId={`plan-${c}`}><Form.Label>{names[c]}</Form.Label>
                    <Form.Control inputMode="decimal" placeholder={c === "COMMISSION_PERCENT" ? "No commission" : "No limit"} value={form.features[c] || ""} onChange={(e) => feature(c, e.target.value)} /></Form.Group>
                ))}
                <fieldset className="col-12">
                  <legend className="fs-6">Products</legend>
                  <div className="d-flex flex-wrap gap-3">
                    {codes.filter(isProduct).map((c) => (
                      <Form.Check key={c} id={`plan-${c}`} label={names[c]} checked={form.features[c] !== "false"} onChange={(e) => feature(c, e.target.checked ? "" : "false")} />
                    ))}
                  </div>
                </fieldset>
              </div>
            </Modal.Body>
            <Modal.Footer><Button variant="outline-secondary" onClick={() => setForm(null)}>Close</Button><Button type="submit">Save plan</Button></Modal.Footer>
          </Form>
        )}
      </Modal>

      <Modal show={!!price} onHide={() => setPrice(null)}>
        {price && (
          <Form onSubmit={savePrice}>
            <Modal.Header closeButton><Modal.Title className="h6">Add price</Modal.Title></Modal.Header>
            <Modal.Body className="d-grid gap-3">
              <Form.Group controlId="price-period"><Form.Label>Billing</Form.Label>
                <Form.Select value={price.billingPeriod} onChange={(e) => setPrice({ ...price, billingPeriod: e.target.value })}>
                  <option value="MONTH">Monthly</option><option value="YEAR">Yearly</option>
                </Form.Select></Form.Group>
              <Form.Group controlId="price-amount"><Form.Label>Amount in AED</Form.Label>
                <Form.Control required type="number" min="0" step="0.01" value={price.amount} onChange={(e) => setPrice({ ...price, amount: e.target.value })} /></Form.Group>
              <Form.Group controlId="price-from"><Form.Label>Valid from (empty = today)</Form.Label>
                <Form.Control type="date" value={price.validFrom} onChange={(e) => setPrice({ ...price, validFrom: e.target.value })} /></Form.Group>
              <p className="small text-muted mb-0">Invoices already made keep their price.</p>
            </Modal.Body>
            <Modal.Footer><Button variant="outline-secondary" onClick={() => setPrice(null)}>Close</Button><Button type="submit">Add price</Button></Modal.Footer>
          </Form>
        )}
      </Modal>
    </Page>
  );
}
