import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axiosInstance from "../../components/AxiosInstance";
import Billing from "./Billing";
import SaasCompanies from "./SaasCompanies";
import SaasCompany from "./SaasCompany";
import SaasPlans from "./SaasPlans";
import SaasSettings from "./SaasSettings";
import SaasNewCompany from "./SaasNewCompany";
import SaasBilling from "./SaasBilling";
import CompanySettings from "./CompanySettings";

jest.mock("../../components/AxiosInstance", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() } }));
jest.mock("../../components/Sidebar", () => () => null);
jest.mock("../../components/TopBar", () => () => null);

// SAAS-SUBSCRIPTION
const company = { id: 5, companyName: "Blue Travel", companyCode: "CMP-5", planName: "Basic", status: "TRIAL", currentPeriodEnd: "2026-12-30", users: 2, agents: 3, bookingsThisMonth: 4, openAmount: 105, overdueAmount: 0, platformCompany: false };
const invoice = { id: 9, number: "T-1", kind: "FIRST", periodStart: "2026-12-16", periodEnd: "2027-01-15", dueDate: "2026-12-16", total: 105, status: "ISSUED", overdue: false };
const subscription = { id: 7, planId: 1, planName: "Basic", billingPeriod: "MONTH", status: "TRIAL", trialUsed: true, activatedAt: null, currentPeriodStart: "2026-12-16", currentPeriodEnd: "2026-12-30", features: { LIMIT_AGENTS: "50", FEATURE_CABS: "false" },
  checklist: [{ code: "FIRST_INVOICE", label: "First invoice paid", done: false, accepted: null, canAccept: false }, { code: "BRANDING", label: "Own details", done: false, accepted: null, canAccept: true }], history: [{ createdAt: "2026-12-16T08:00:00Z", event: "TRIAL_STARTED", actor: "root", reason: "14 days" }] };
const payments = [{ id: 1, orderId: "SUB1", method: "CCAVENUE", amount: 105, status: "INITIATED", needsAttention: false, number: "T-1", companyName: "Blue Travel", companyProfileId: 5, createdDate: "2026-12-16T08:00:00Z" },
  { id: 2, transferReference: "TR9", method: "BANK_TRANSFER", amount: 50, status: "VERIFIED", needsAttention: false, number: "T-2", companyName: "Red Tours", companyProfileId: 6, createdDate: "2026-12-16T09:00:00Z" }];
const menu = [{ code: "top_hotel", label: "Hotel Booking", parentCode: null, visible: true }, { code: "nb_hotel", label: "New hotel", parentCode: "top_hotel", visible: true }];
const names = { LIMIT_AGENTS: "Agents", LIMIT_USERS: "Staff and admin logins", FEATURE_CABS: "Cabs and drivers" };
const answers = {
  "/api/super-admin/saas/dashboard": { companies: 2, byStatus: { TRIAL: 1, PLATFORM: 1 }, paidThisMonth: 0, openAmount: 105, overdueAmount: 0, missingSettings: ["VAT"], paymentsNeedingAttention: [], endingSoon: [] },
  "/api/super-admin/saas/companies": [company, { ...company, id: 1, companyName: "Main", status: null, platformCompany: true }],
  "/api/super-admin/saas/companies/5": { ...company, logins: [{ id: 1, username: "blue_admin", type: "ADMIN", active: true }], subscription, invoices: [invoice] },
  "/api/super-admin/saas/plans": { plans: [{ id: 1, code: "BASIC", name: "Basic", status: "DRAFT", visibility: "PUBLIC", subscribers: 1, prices: [{ id: 1, billingPeriod: "MONTH", amount: 105, validFrom: "2026-12-16", validTo: null }], features: subscription.features }], featureNames: names },
  "/api/super-admin/saas/settings": [{ id: "S-11", name: "VAT rate", whileBlank: "Invoices cannot be issued", hint: "a percentage", value: null }],
  "/api/company/subscription": { status: "READ_ONLY", platformCompany: false, subscription: { ...subscription, status: "READ_ONLY" }, use: { LIMIT_AGENTS: 3 }, cardPayment: true, featureNames: names },
  "/api/company/subscription/invoices": [invoice],
  "/api/super-admin/saas/invoices": [{ ...invoice, companyName: "Blue Travel", companyProfileId: 5, taxAmount: 5 }],
  "/api/super-admin/saas/payments": payments,
  "/api/super-admin/saas/reconciliation": { invoices: 1, paidInvoices: 50, vat: 0, card: 0, transfer: 50, differences: [] },
  "/api/super-admin/saas/companies/5/settings": [],
  "/api/company/settings": [{ key: "BANK_IBAN", label: "IBAN", hint: "Empty: not printed", value: "AE07" }],
  "/api/company/menus/staff": menu,
  "/api/company/menus/agent": menu,
  "/api/company/subscription/payments": payments.slice(0, 1),
  "/api/company/subscription/plans": [{ id: 2, name: "Big", features: {}, prices: { MONTH: 500 } }],
  "/api/company/subscription/payments/SUB1": { orderId: "SUB1", status: "VERIFIED", needsAttention: false, number: "T-1" },
  "/api/company/subscription/credit-notes": [],
  "/api/super-admin/saas/credit-notes": [],
};

let root;
const show = async (path, url, page) => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  document.body.innerHTML = "";
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<MemoryRouter initialEntries={[url]}><Routes><Route path={path} element={page} /></Routes></MemoryRouter>);
  });
  await act(async () => {});
  return host.textContent;
};
const button = (text) => [...document.querySelectorAll("button")].find((b) => b.textContent === text);

beforeEach(() => {
  jest.clearAllMocks();
  axiosInstance.get.mockImplementation((url) => (answers[url] ? Promise.resolve({ data: answers[url] }) : Promise.reject(new Error(url))));
});
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
});

test("companies: figures, status and the platform company", async () => {
  const text = await show("/saas/companies", "/saas/companies", <SaasCompanies />);
  expect(text).toContain("Blue Travel");
  expect(text).toContain("Runs the platform");
  expect(text).toContain("AED 105.00");
  expect(text).toContain("1 billing settings are not filled in");
});

test("company: cannot be activated before the checklist is complete", async () => {
  const text = await show("/saas/companies/:id", "/saas/companies/5", <SaasCompany />);
  expect(text).toContain("First invoice paid");
  expect(text).toContain("blue_admin");
  expect(button("Activate").disabled).toBe(true);
  expect(button("Accept without it")).toBeTruthy();
  expect(button("Make read-only")).toBeTruthy();
  expect(button("Start trial")).toBeFalsy();
  expect(button("Record transfer")).toBeTruthy(); // an older answer without the flag keeps the button
});

// SAAS-TRANSFER-OFFER: no "Record transfer" while setting S-16 does not allow bank transfers
test("company: bank transfer offered only when allowed", async () => {
  const detail = answers["/api/super-admin/saas/companies/5"];
  answers["/api/super-admin/saas/companies/5"] = { ...detail, transfersAllowed: false };
  try {
    await show("/saas/companies/:id", "/saas/companies/5", <SaasCompany />);
    expect(button("Record transfer")).toBeFalsy();
    expect(button("Void")).toBeTruthy();
  } finally {
    answers["/api/super-admin/saas/companies/5"] = detail;
  }
});

// SAAS-CREDIT-NOTE: offered on a paid invoice that is not credited in full; both sides list the credit notes
test("credit notes: offered on a paid invoice, listed for the platform and the company", async () => {
  const detail = answers["/api/super-admin/saas/companies/5"];
  const paid = { ...invoice, id: 10, number: "T-2", status: "PAID", credited: 40 };
  const full = { ...invoice, id: 11, number: "T-3", status: "PAID", credited: 105 };
  const note = { id: 3, number: "TCN-1", invoiceId: 10, invoiceNumber: "T-2", companyProfileId: 5, companyName: "Blue Travel", reason: "two weeks not used", refundReference: null, taxAmount: 1.9, total: 40 };
  const saved = { c: answers["/api/company/subscription/credit-notes"], p: answers["/api/super-admin/saas/credit-notes"], i: answers["/api/company/subscription/invoices"] };
  answers["/api/super-admin/saas/companies/5"] = { ...detail, invoices: [invoice, paid] };
  answers["/api/company/subscription/credit-notes"] = [note];
  answers["/api/super-admin/saas/credit-notes"] = [note];
  answers["/api/company/subscription/invoices"] = [paid];
  try {
    const company = await show("/saas/companies/:id", "/saas/companies/5", <SaasCompany />);
    expect(company).toContain("credited AED 40.00");
    expect([...document.querySelectorAll("button")].filter((b) => b.textContent === "Credit note")).toHaveLength(1);
    answers["/api/super-admin/saas/companies/5"] = { ...detail, invoices: [full] };
    await show("/saas/companies/:id", "/saas/companies/5", <SaasCompany />);
    expect(button("Credit note")).toBeFalsy();
    const platform = await show("/saas/billing", "/saas/billing", <SaasBilling />);
    expect(platform).toContain("Credit notes (1)");
    expect(platform).toContain("two weeks not used");
    const own = await show("/billing", "/billing", <Billing />);
    expect(own).toContain("TCN-1");
    expect(own).toContain("credited AED 40.00");
  } finally {
    answers["/api/super-admin/saas/companies/5"] = detail;
    answers["/api/company/subscription/credit-notes"] = saved.c;
    answers["/api/super-admin/saas/credit-notes"] = saved.p;
    answers["/api/company/subscription/invoices"] = saved.i;
  }
});

test("plans and settings", async () => {
  expect(await show("/p", "/p", <SaasPlans />)).toContain("Without: Cabs and drivers");
  expect(await show("/s", "/s", <SaasSettings />)).toContain("Invoices cannot be issued");
});

test("billing: tells a read-only company how to go on, and reports the payment it came back from", async () => {
  const text = await show("/billing", "/billing?order=SUB1", <Billing />);
  expect(text).toContain("Your account is read-only");
  expect(text).toContain("Payment received for invoice T-1");
  expect(text).toContain("Agents: 3 of 50");
  axiosInstance.post.mockResolvedValue({ data: { gatewayUrl: "https://gateway.test/", accessCode: "A", encRequest: "E" } });
  const submit = jest.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
  await act(async () => button("Pay by card").click());
  expect(axiosInstance.post).toHaveBeenCalledWith("/api/company/subscription/invoices/9/pay");
  expect(submit).toHaveBeenCalledTimes(1);
  submit.mockRestore();
});

// React listens for "input"/"change" events on the native value setter
const fill = async (el, value) => {
  const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  });
};

test("new company: company, first administrator and plan go out together", async () => {
  answers["/api/super-admin/saas/plans"].plans[0].status = "PUBLISHED";
  await show("/saas/companies/new", "/saas/companies/new", <SaasNewCompany />);
  axiosInstance.post.mockResolvedValue({ data: { id: 12 } });
  await fill(document.getElementById("new-companyName"), "Green Tours");
  await fill(document.getElementById("new-mailId"), "g@example.test");
  await fill(document.getElementById("new-username"), "green_admin");
  await fill(document.getElementById("new-password"), "Example1!");
  await fill(document.getElementById("new-plan"), "1");
  await act(async () => button("Create company").click());
  answers["/api/super-admin/saas/plans"].plans[0].status = "DRAFT";
  expect(axiosInstance.post).toHaveBeenCalledWith("/api/super-admin/saas/companies", expect.objectContaining({ companyName: "Green Tours", planId: 1, billingPeriod: "MONTH", admin: { username: "green_admin", password: "Example1!" } }));
});

test("platform billing: filters and checking a waiting payment", async () => {
  const text = await show("/saas/billing", "/saas/billing", <SaasBilling />);
  expect(text).toContain("Every paid invoice has one confirmed payment");
  expect(text).toContain("TR9");
  axiosInstance.post.mockResolvedValue({ data: {} });
  await act(async () => button("Check now").click());
  expect(axiosInstance.post).toHaveBeenCalledWith("/api/super-admin/saas/payments/SUB1/check");
  await fill(document.querySelector('[aria-label="Payment status"]'), "INITIATED");
  expect(document.body.textContent).not.toContain("TR9");
  await fill(document.querySelector('[aria-label="Search"]'), "nobody");
  expect(document.body.textContent).toContain("No invoices found");
});

test("company settings: saves what was changed, and hidden menus", async () => {
  await show("/company-settings", "/company-settings", <CompanySettings />);
  axiosInstance.put.mockResolvedValue({ data: [] });
  await fill(document.getElementById("set-BANK_IBAN"), "AE08");
  const [saveSettings, saveMenus] = [...document.querySelectorAll("button")].filter((b) => b.textContent === "Save");
  await act(async () => document.getElementById("staff-nb_hotel").click());
  await act(async () => saveMenus.click());
  expect(axiosInstance.put).toHaveBeenCalledWith("/api/company/menus/staff", { hidden: ["nb_hotel"] });
  await act(async () => saveSettings.click());
  expect(axiosInstance.put).toHaveBeenCalledWith("/api/company/settings", { BANK_IBAN: "AE08" });
});

test("billing: a company asks for another plan", async () => {
  const text = await show("/billing", "/billing", <Billing />);
  expect(text).toContain("Change or end your plan");
  axiosInstance.post.mockResolvedValue({ data: answers["/api/company/subscription"] });
  await fill(document.getElementById("wish-plan"), "2");
  expect(document.body.textContent).toContain("AED 500.00");
  await act(async () => button("Ask for this plan").click());
  expect(axiosInstance.post).toHaveBeenCalledWith("/api/company/subscription/request", { kind: "PLAN", planId: 2, billingPeriod: "MONTH", note: "" });
});

// SAAS-LEDGER (R-19): with the ledger switched off nothing of it is shown or asked for
test("ledger switched off: no Ledger button, no statement request", async () => {
  await show("/saas/companies", "/saas/companies", <SaasCompanies />);
  expect(button("Ledger")).toBeFalsy();
  const own = await show("/billing", "/billing", <Billing />);
  expect(own).not.toContain("Account statement");
  expect(axiosInstance.get).not.toHaveBeenCalledWith("/api/company/subscription/statement");
});
