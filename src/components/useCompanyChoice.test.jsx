import React from "react";
import { createRoot } from "react-dom/client";
import { act, Simulate } from "react-dom/test-utils";
import useCompanyChoice from "./useCompanyChoice";
import axiosInstance from "./AxiosInstance";

jest.mock("./AxiosInstance", () => ({ __esModule: true, default: { get: jest.fn() } }));

let api;
let root;
const Probe = () => {
  api = useCompanyChoice({ text: "Pick one" });
  return api.companyModal;
};
const asks = () => Promise.reject({ response: { data: { code: "TENANT_COMPANY_REQUIRED" } } });
const button = (label) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  axiosInstance.get.mockResolvedValue({ data: [{ companyProfileId: 82, companyName: "Company B" }] });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<Probe />));
});
afterEach(async () => act(async () => root.unmount()));

test("a normal save never opens the window", async () => {
  const send = jest.fn().mockResolvedValue("saved");
  await expect(api.withCompany(send)).resolves.toBe("saved");
  expect(send.mock.calls).toEqual([[undefined]]);
  expect(document.querySelector("select")).toBeNull();
});

test("another error is passed on", async () => {
  await expect(api.withCompany(() => Promise.reject(new Error("x")))).rejects.toThrow("x");
});

test("sends again with the chosen company", async () => {
  const send = jest.fn((id) => (id ? Promise.resolve("saved") : asks()));
  let result;
  await act(async () => {
    result = api.withCompany(send);
  });
  expect(document.body.textContent).toContain("Pick one");
  const select = document.querySelector("select");
  await act(async () => {
    select.value = "82";
    Simulate.change(select);
  });
  await act(async () => button("Save").click());
  await expect(result).resolves.toBe("saved");
  expect(send).toHaveBeenLastCalledWith("82");
});

test("closing the window saves nothing", async () => {
  const send = jest.fn(asks);
  let result;
  await act(async () => {
    result = api.withCompany(send);
  });
  await act(async () => button("Close").click());
  await expect(result).resolves.toBeNull();
  expect(send).toHaveBeenCalledTimes(1);
});
