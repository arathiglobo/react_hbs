import React from "react";
import { createRoot } from "react-dom/client";
import { act, Simulate } from "react-dom/test-utils";
import ChooseCompanyModal, { needsCompanyChoice } from "./ChooseCompanyModal";
import axiosInstance from "./AxiosInstance";

jest.mock("./AxiosInstance", () => ({ __esModule: true, default: { get: jest.fn() } }));

// SAAS-TENANT-BATCH4A
let root;
const show = async (props) => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<ChooseCompanyModal onClose={() => {}} onConfirm={() => {}} {...props} />);
  });
};
const approve = () => [...document.querySelectorAll("button")].find((b) => b.textContent === "Approve");

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
});

test("opens only for the server's company question", () => {
  expect(needsCompanyChoice({ response: { data: { code: "TENANT_COMPANY_REQUIRED" } } })).toBe(true);
  expect(needsCompanyChoice({ response: { data: { code: "TENANT_ACCESS_DENIED" } } })).toBe(false);
  expect(needsCompanyChoice(new Error("network"))).toBe(false);
});

test("loads no companies while closed", async () => {
  await show({ show: false });
  expect(axiosInstance.get).not.toHaveBeenCalled();
});

test("a company must be chosen before approving", async () => {
  axiosInstance.get.mockResolvedValue({ data: [{ companyProfileId: 82, companyName: "Company B" }] });
  const onConfirm = jest.fn();
  await show({ show: true, onConfirm });
  expect(document.body.textContent).toContain("Company B");
  expect(approve().disabled).toBe(true);
  const select = document.querySelector("select");
  await act(async () => {
    select.value = "82";
    Simulate.change(select);
  });
  expect(approve().disabled).toBe(false);
  await act(async () => approve().click());
  expect(onConfirm).toHaveBeenCalledWith("82");
});

// SAAS-SIGNUP-PICK-MASTERS (owner decision D-2)
const choose = async (select, value) => {
  await act(async () => {
    select.value = value;
    Simulate.change(select);
  });
};

test("asks for the company's own plan and category when the server requires them", async () => {
  axiosInstance.get.mockResolvedValue({ data: [{ companyProfileId: 82, companyName: "Company B" }] });
  const mastersFor = jest.fn().mockResolvedValue({
    required: true,
    markupTypes: [{ id: 7, name: "B plan" }],
    agentCategories: [{ id: 9, name: "B category" }],
  });
  const onConfirm = jest.fn();
  await show({ show: true, onConfirm, mastersFor });
  await choose(document.querySelector("select"), "82");
  expect(mastersFor).toHaveBeenCalledWith("82");
  expect(document.body.textContent).toContain("B plan");
  expect(document.body.textContent).toContain("B category");
  expect(approve().disabled).toBe(true);
  const [, plan, category] = document.querySelectorAll("select");
  await choose(plan, "7");
  expect(approve().disabled).toBe(true);
  await choose(category, "9");
  expect(approve().disabled).toBe(false);
  await act(async () => approve().click());
  expect(onConfirm).toHaveBeenCalledWith("82", { markupTypeId: "7", agentCategoryId: "9" });
});

test("approves with the company alone when the server does not require a pick", async () => {
  axiosInstance.get.mockResolvedValue({ data: [{ companyProfileId: 1, companyName: "Company 1" }] });
  const mastersFor = jest.fn().mockResolvedValue({ required: false, markupTypes: [], agentCategories: [] });
  const onConfirm = jest.fn();
  await show({ show: true, onConfirm, mastersFor });
  await choose(document.querySelector("select"), "1");
  expect(document.querySelectorAll("select").length).toBe(1);
  expect(approve().disabled).toBe(false);
  await act(async () => approve().click());
  expect(onConfirm).toHaveBeenCalledWith("1");
});

test("a company without plans or categories cannot take the agent yet", async () => {
  axiosInstance.get.mockResolvedValue({ data: [{ companyProfileId: 95, companyName: "Company D" }] });
  const mastersFor = jest.fn().mockResolvedValue({ required: true, markupTypes: [{ id: 3, name: "D plan" }], agentCategories: [] });
  await show({ show: true, mastersFor });
  await choose(document.querySelector("select"), "95");
  expect(document.body.textContent).toContain("no markup plan or no agent category yet");
  expect(approve().disabled).toBe(true);
});

test("the approval stays closed when the lists cannot be loaded", async () => {
  axiosInstance.get.mockResolvedValue({ data: [{ companyProfileId: 82, companyName: "Company B" }] });
  const mastersFor = jest.fn().mockRejectedValue(new Error("network"));
  await show({ show: true, mastersFor });
  await choose(document.querySelector("select"), "82");
  expect(document.body.textContent).toContain("could not be loaded");
  expect(approve().disabled).toBe(true);
});
