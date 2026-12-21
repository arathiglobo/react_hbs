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
