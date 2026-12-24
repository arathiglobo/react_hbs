import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Swal from "sweetalert2";
import axiosInstance from "../../components/AxiosInstance";
import SaasLedger from "./SaasLedger";
import SaasCompanies from "./SaasCompanies";
import SaasBilling from "./SaasBilling";
import Billing from "./Billing";
import SaasCompany from "./SaasCompany";

// SAAS-LEDGER (R-19): the ledger pages with hbs.saas.ledger.enabled on
jest.mock("../../components/AxiosInstance", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() } }));
jest.mock("../../components/Sidebar", () => () => null);
jest.mock("../../components/TopBar", () => () => null);
jest.mock("../../hooks/useSaasModule", () => () => ({ enabled: true, platform: true, ledger: true }));
jest.mock("sweetalert2", () => ({ __esModule: true, default: { fire: jest.fn(), showValidationMessage: jest.fn() } }));
// SAAS-LEDGER-L6: the login's roles, as the website keeps them
let mockRole = "super_admin";
jest.mock("../../utils/authSession", () => ({ ...jest.requireActual("../../utils/authSession"), getUserRole: () => mockRole }));

const L = "/api/super-admin/saas/ledger";
const API_PLATFORM = "/api/super-admin/saas";
const line = (account, debit, credit) => ({ account, debit, credit, companyProfileId: null });
const checks = {
  unbalancedEntries: [], trialBalanced: true, debit: 155, credit: 155, numbers: [{ series: "Invoices", numbersGiven: 2, documents: 2, gap: false }],
  missing: [{ what: "Payment received", id: 4, document: "TR1", companyProfileId: 5, companyName: "Blue Travel" }], balancesDisagree: [],
  unmatchedPayments: [{ id: 8, orderId: "SUB8", amount: 50, number: "T-2", companyName: "Red Tours", posted: false, statusMessage: "Paid 5.00 AED for order SUB8" }],
  toRefund: [{ kind: "CREDIT_NOTE", creditNoteId: 3, orderId: null, document: "TCN-1", amount: 40, companyProfileId: 5, companyName: "Blue Travel" },
    { kind: "PAYMENT", creditNoteId: null, orderId: "SUB9", document: "SUB9", amount: 50, companyProfileId: 6, companyName: "Red Tours" }],
  cardMoneyNotSettled: 100, adjustments: 0, latePostings: 1, inOrder: false,
};
const accounts = [
  { code: "TENANT_RECEIVABLE", name: "Tenant receivable", type: "ASSET", inUse: true, debit: 105, credit: 40, balance: 65, accountantCode: "1100" },
  { code: "SUBSCRIPTION_REVENUE", name: "Subscription revenue", type: "REVENUE", inUse: true, debit: 38.1, credit: 100, balance: -61.9 },
  { code: "DISCOUNTS", name: "Discounts", type: "CONTRA_REVENUE", inUse: false, debit: 0, credit: 0, balance: 0 },
];
const journal = [{ id: 2, entryDate: "2026-12-24", factDate: "2026-12-20", adjustment: true, sourceType: "CREDIT_NOTE", purpose: "ISSUED", description: "Credit note TCN-1", document: "TCN-1",
  companyProfileId: 5, companyName: "Blue Travel", late: true, postedBy: "root", postedAt: "2026-12-24T06:00:00Z",
  lines: [line("SUBSCRIPTION_REVENUE", 38.1, 0), line("TAX_PAYABLE", 1.9, 0), line("TENANT_RECEIVABLE", 0, 40)] }];
const statement = { rows: [{ entryDate: "2026-12-16", description: "Invoice T-1", document: "T-1", debit: 105, credit: 0, balance: 105 },
  { entryDate: "2026-12-24", description: "Credit note TCN-1", document: "TCN-1", debit: 0, credit: 40, balance: 65 }], balance: 65 };
const answers = {
  [`${L}/checks`]: checks,
  [`${L}/trial-balance`]: { until: "2026-12-24", accounts, debit: 143.1, credit: 140, balanced: false },
  [`${L}/balances`]: [{ companyProfileId: 5, companyName: "Blue Travel", receivable: 65, creditBalance: 0, documentsReceivable: 65, documentsCredit: 0, agrees: true }],
  [`${L}/journal`]: journal,
  [`${L}/settlements`]: [{ id: 1, reference: "ST-1", settledDate: "2026-12-24", gross: 50, fees: 1.25, net: 48.75, note: null, createdBy: "root" }],
  // [`${L}/refunds`]: [],
  [`${L}/refunds`]: [{ id: 1, companyProfileId: 6, companyName: "Red Tours", creditNoteId: null, creditNote: null, paymentId: 9, orderId: "SUB7", amount: 50, reference: "RF-0",
    paidDate: "2026-12-24", paidFrom: "CCAVENUE", reason: "paid twice", createdBy: "root" }], // SAAS-LEDGER-L2
  [`${L}/accounts`]: [{ code: "TENANT_RECEIVABLE", name: "Tenant receivable", type: "ASSET", perCompany: true, inUse: true, accountantCode: "1100", accountantName: "Trade debtors" },
    { code: "BANK", name: "Bank", type: "ASSET", perCompany: false, inUse: true, accountantCode: null, accountantName: null }], // SAAS-LEDGER-L1
  [`${L}/periods`]: [{ month: "2026-11", note: "checked", closedBy: "root", closedAt: "2026-12-01T08:00:00Z" }],
  [`${L}/statement/5`]: statement,
  "/api/super-admin/saas/dashboard": { companies: 1, byStatus: {}, paidThisMonth: 0, openAmount: 0, overdueAmount: 0, missingSettings: [], paymentsNeedingAttention: [], endingSoon: [] },
  "/api/super-admin/saas/companies": [],
  "/api/super-admin/saas/invoices": [],
  "/api/super-admin/saas/payments": [],
  "/api/super-admin/saas/credit-notes": [],
  "/api/super-admin/saas/reconciliation": { invoices: 0, paidInvoices: 0, vat: 0, card: 0, transfer: 0, differences: [] },
  "/api/company/subscription": { status: "ACTIVE", platformCompany: false, subscription: { id: 7, planName: "Basic", billingPeriod: "MONTH", status: "ACTIVE", features: {} }, use: {}, cardPayment: false, featureNames: {} },
  "/api/company/subscription/invoices": [],
  "/api/company/subscription/payments": [],
  "/api/company/subscription/plans": [],
  "/api/company/subscription/credit-notes": [],
  "/api/company/subscription/statement": statement,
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
  await act(async () => {});
  return host.textContent;
};
const button = (text) => [...document.querySelectorAll("button")].find((b) => b.textContent === text);
const fill = async (el, value) => {
  const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRole = "super_admin";
  axiosInstance.get.mockImplementation((url) => (answers[url] ? Promise.resolve({ data: answers[url] }) : Promise.reject(new Error(url))));
  Swal.fire.mockResolvedValue({ isConfirmed: false });
});
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
});

test("ledger: checks, trial balance, balances, journal, settlements and closed months", async () => {
  const text = await show("/saas/ledger", "/saas/ledger", <SaasLedger />);
  expect(text).toContain("Needs attention");
  expect(text).toContain("1 fact has no entry yet: Payment received TR1 (Blue Travel)");
  expect(text).toContain("Not posted: the amount is not clear");
  expect(text).toContain("Card payment SUB9 not needed by its invoice");
  expect(text).toContain("Card money at CC Avenue, not settled yet: AED 100.00");
  expect(text).toContain("Not balanced");
  expect(text).toContain("AED 61.90 Cr");
  expect(text).toContain("Discounts (not used yet)");
  expect(text).toContain("Agrees");
  expect(text).toContain("Journal (1)");
  expect(text).toContain("happened 2026-12-20");
  expect(text).toContain("adjustment");
  expect(text).toContain("Tax payable (VAT)");
  expect(text).toContain("AED 48.75");
  expect(text).toContain("2026-11: closed by root");
  // SAAS-LEDGER-L1/L2
  expect(text).toContain("Accountant's code");
  expect(text).toContain("1100");
  expect(text).toContain("Trade debtors");
  expect(text).toContain("not entered yet");
  expect(text).toContain("Taken by CC Avenue from its next payout");
});

test("ledger: posting missing entries, a company statement and the journal filter", async () => {
  await show("/saas/ledger", "/saas/ledger", <SaasLedger />);
  axiosInstance.post.mockResolvedValue({ data: { posted: 1, failed: [] } });
  await act(async () => button("Post missing entries").click());
  expect(axiosInstance.post).toHaveBeenCalledWith(`${L}/backfill`);
  expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ text: "1 entry posted." }));
  await act(async () => button("Statement").click());
  expect(document.body.textContent).toContain("Statement: Blue Travel");
  expect(document.body.textContent).toContain("Owed by the company: AED 65.00");
  await fill(document.querySelector('[aria-label="Company"]'), "5");
  expect(axiosInstance.get).toHaveBeenCalledWith(`${L}/journal`, { params: { company: "5" } });
  await fill(document.querySelector('[aria-label="Until"]'), "2026-11-30");
  expect(axiosInstance.get).toHaveBeenCalledWith(`${L}/trial-balance`, { params: { until: "2026-11-30" } });
});

test("ledger: a refund and a settlement are recorded with what was entered", async () => {
  await show("/saas/ledger", "/saas/ledger", <SaasLedger />);
  axiosInstance.post.mockResolvedValue({ data: {} });
  // Swal.fire.mockResolvedValueOnce({ isConfirmed: true, value: { reference: "RF-1", paidDate: "2026-12-24", reason: "paid back" } });
  Swal.fire.mockResolvedValueOnce({ isConfirmed: true, value: { reference: "RF-1", paidDate: "2026-12-24", reason: "paid back", paidFrom: "CCAVENUE" } }); // SAAS-LEDGER-L2
  await act(async () => [...document.querySelectorAll("button")].filter((b) => b.textContent === "Record refund")[1].click());
  expect(Swal.fire.mock.calls[0][0].html).toContain('<option value="CCAVENUE">Taken by CC Avenue from its next payout</option>');
  // expect(axiosInstance.post).toHaveBeenCalledWith(`${L}/refunds`, { reference: "RF-1", paidDate: "2026-12-24", reason: "paid back", orderId: "SUB9" });
  expect(axiosInstance.post).toHaveBeenCalledWith(`${L}/refunds`, { reference: "RF-1", paidDate: "2026-12-24", reason: "paid back", paidFrom: "CCAVENUE", orderId: "SUB9" });
  Swal.fire.mockResolvedValueOnce({ isConfirmed: true, value: { reference: "ST-2", settledDate: "2026-12-24", gross: "50", fees: "1.25", note: null } });
  await act(async () => button("Record settlement").click());
  expect(axiosInstance.post).toHaveBeenCalledWith(`${L}/settlements`, { reference: "ST-2", settledDate: "2026-12-24", gross: 50, fees: 1.25, note: null });
  Swal.fire.mockResolvedValueOnce({ isConfirmed: true, value: { month: "2026-11", note: null } }).mockResolvedValueOnce({ isConfirmed: false });
  await act(async () => button("Close a month").click());
  expect(axiosInstance.post).not.toHaveBeenCalledWith(`${L}/periods`, expect.anything()); // not without the second "yes"
});

test("ledger switched on: a Ledger way in for the platform, a statement for the company", async () => {
  await show("/saas/companies", "/saas/companies", <SaasCompanies />);
  expect(button("Ledger")).toBeTruthy();
  await show("/saas/billing", "/saas/billing", <SaasBilling />);
  expect([...document.querySelectorAll("a")].some((a) => a.textContent === "Ledger" && a.getAttribute("href") === "/saas/ledger")).toBe(true);
  const own = await show("/billing", "/billing", <Billing />);
  expect(own).toContain("Account statement");
  expect(own).toContain("Credit note TCN-1");
  expect(own).toContain("Owed by the company: AED 65.00");
});

// SAAS-LEDGER-L6 and L-1 (owner decisions, 24 Dec): only a super admin closes a month or enters the accountant's codes
test("ledger: a great admin reads but cannot close a month or enter codes; a super admin enters a code", async () => {
  mockRole = "great_admin";
  const text = await show("/saas/ledger", "/saas/ledger", <SaasLedger />);
  expect(text).toContain("Only a super admin can close a month.");
  expect(button("Close a month")).toBeFalsy();
  expect(button("Enter a code")).toBeFalsy();
  expect(button("Record settlement")).toBeTruthy();
  mockRole = "super_admin";
  await show("/saas/ledger", "/saas/ledger", <SaasLedger />);
  expect(button("Close a month")).toBeTruthy();
  axiosInstance.post.mockResolvedValue({ data: [] });
  Swal.fire.mockResolvedValueOnce({ isConfirmed: true, value: { account: "BANK", accountantCode: "1010", accountantName: null, approvedBy: "Finance manager" } });
  await act(async () => button("Enter a code").click());
  expect(Swal.fire.mock.calls[0][0].html).toContain('<option value="BANK">Bank</option>');
  expect(axiosInstance.post).toHaveBeenCalledWith(`${L}/account-map`, { account: "BANK", accountantCode: "1010", accountantName: null, approvedBy: "Finance manager" });
});

// SAAS-LEDGER-L2: a credit note paid back at issue says where the money came from (only asked while the ledger is on)
test("ledger: a credit note with a refund reference asks where it was paid from", async () => {
  const subscription = { id: 7, planId: 1, planName: "Basic", billingPeriod: "MONTH", status: "ACTIVE", trialUsed: true, currentPeriodStart: "2026-12-16", currentPeriodEnd: "2027-01-15", features: {},
    checklist: [], history: [] };
  const paid = { id: 10, number: "T-2", kind: "FIRST", periodStart: "2026-12-16", periodEnd: "2027-01-15", dueDate: "2026-12-16", total: 105, status: "PAID", overdue: false, credited: 0 };
  answers["/api/super-admin/saas/companies/5"] = { id: 5, companyName: "Blue Travel", companyCode: "CMP-5", status: "ACTIVE", platformCompany: false, logins: [], subscription, invoices: [paid] };
  answers["/api/super-admin/saas/plans"] = { plans: [], featureNames: {} };
  answers["/api/super-admin/saas/companies/5/settings"] = [];
  try {
    await show("/saas/companies/:id", "/saas/companies/5", <SaasCompany />);
    axiosInstance.post.mockResolvedValue({ data: {} });
    Swal.fire.mockResolvedValueOnce({ isConfirmed: true, value: "10" }).mockResolvedValueOnce({ isConfirmed: true, value: "goodwill" })
      .mockResolvedValueOnce({ isConfirmed: true, value: "RF-CCA-1" }).mockResolvedValueOnce({ isConfirmed: true, value: "CCAVENUE" });
    await act(async () => button("Credit note").click());
    expect(Swal.fire.mock.calls[3][0]).toEqual(expect.objectContaining({ title: "Paid from", input: "select", inputValue: "BANK" }));
    expect(axiosInstance.post).toHaveBeenCalledWith(`${API_PLATFORM}/invoices/10/credit-notes`, { amount: 10, reason: "goodwill", refundReference: "RF-CCA-1", refundPaidFrom: "CCAVENUE" });
    // without a refund reference nothing more is asked
    jest.clearAllMocks();
    Swal.fire.mockResolvedValueOnce({ isConfirmed: true, value: "10" }).mockResolvedValueOnce({ isConfirmed: true, value: "goodwill" }).mockResolvedValueOnce({ isConfirmed: true, value: "" });
    await act(async () => button("Credit note").click());
    expect(Swal.fire).toHaveBeenCalledTimes(3);
    expect(axiosInstance.post).toHaveBeenCalledWith(`${API_PLATFORM}/invoices/10/credit-notes`, { amount: 10, reason: "goodwill", refundReference: null });
  } finally {
    delete answers["/api/super-admin/saas/companies/5"];
    delete answers["/api/super-admin/saas/plans"];
    delete answers["/api/super-admin/saas/companies/5/settings"];
  }
});
