import React, { useEffect, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import axiosInstance from "../../components/AxiosInstance";
import { API, call, Page, Section } from "./saasUi";

const EMPTY = { companyName: "", authorizedPerson: "", mailId: "", telephone: "", website: "", address: "", username: "", password: "", planId: "", billingPeriod: "MONTH" };

/** Platform administrators: a company with its first administrator, and its plan when one is chosen. */
export default function SaasNewCompany() {
  const navigate = useNavigate();
  const [v, setV] = useState(EMPTY);
  const [plans, setPlans] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call(axiosInstance.get(`${API}/plans`)).then((d) => setPlans((d?.plans || []).filter((p) => p.status === "PUBLISHED" && !p.companyProfileId)));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { username, password, planId, billingPeriod, ...company } = v;
    const c = await call(
      axiosInstance.post(`${API}/companies`, { ...company, admin: { username, password }, planId: planId ? Number(planId) : null, billingPeriod }),
      "Company created",
    );
    setBusy(false);
    if (c) navigate(`/saas/companies/${c.id}`, { replace: true });
  };

  const field = (name, label, props = {}) => (
    <Form.Group className="col-md-6" controlId={`new-${name}`}>
      <Form.Label>{label}</Form.Label>
      <Form.Control value={v[name]} onChange={(e) => setV({ ...v, [name]: e.target.value })} {...props} />
    </Form.Group>
  );

  return (
    <Page title="New company" back="/saas/companies">
      <Form onSubmit={save} style={{ maxWidth: 900 }}>
        <Section title="Company">
          <div className="row g-3">
            {field("companyName", "Company name", { required: true, maxLength: 255 })}
            {field("authorizedPerson", "Contact person", { maxLength: 150 })}
            {field("mailId", "E-mail for alerts", { type: "email", required: true, maxLength: 100 })}
            {field("telephone", "Telephone", { maxLength: 20 })}
            {field("website", "Website", { maxLength: 255 })}
            {field("address", "Address", { maxLength: 1000 })}
          </div>
        </Section>
        <Section title="First administrator">
          <div className="row g-3">
            {field("username", "User name", { required: true, maxLength: 100, autoComplete: "off" })}
            {field("password", "Password", { type: "password", required: true, autoComplete: "new-password" })}
          </div>
          <p className="small text-muted mt-2 mb-0">The password needs a capital letter, a small letter, a digit and one of @$!%*?&amp;. Please give it to the administrator yourself; no e-mail is sent.</p>
        </Section>
        <Section title="Plan">
          <div className="row g-3">
            <Form.Group className="col-md-6" controlId="new-plan">
              <Form.Label>Plan</Form.Label>
              <Form.Select value={v.planId} onChange={(e) => setV({ ...v, planId: e.target.value })}>
                <option value="">Choose later</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Form.Select>
            </Form.Group>
            <Form.Group className="col-md-6" controlId="new-period">
              <Form.Label>Billing</Form.Label>
              <Form.Select value={v.billingPeriod} disabled={!v.planId} onChange={(e) => setV({ ...v, billingPeriod: e.target.value })}>
                <option value="MONTH">Monthly</option>
                <option value="YEAR">Yearly</option>
              </Form.Select>
            </Form.Group>
          </div>
        </Section>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Create company"}</Button>
      </Form>
    </Page>
  );
}
