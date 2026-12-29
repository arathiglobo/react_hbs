// The authenticator is mandatory: this page adds and swaps devices, but offers
// no way to end up without one.
import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter } from "react-router-dom";

import axiosInstance from "../../components/AxiosInstance";
import TwoFactorAuth from "./TwoFactorAuth";

jest.mock("../../components/AxiosInstance", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));
jest.mock("../../components/Sidebar", () => () => null);
jest.mock("../../components/TopBar", () => () => null);

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const device = (id, deviceName) => ({ id, deviceName, addedAt: "2026-12-29T10:00:00", lastUsedAt: null });
const Shell = ({ children }) => <div>{children}</div>;

let container;
let root;

beforeEach(() => {
  sessionStorage.clear();
  sessionStorage.setItem("userRole", "AGENT");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  sessionStorage.clear();
});

const render = async (status) => {
  axiosInstance.get.mockResolvedValue({ data: status });
  await act(async () => {
    root.render(
      <MemoryRouter>
        <TwoFactorAuth Shell={Shell} />
      </MemoryRouter>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const buttons = (label) =>
  [...container.querySelectorAll("button")].filter((b) => b.textContent.trim() === label);

test("mandatory, one device: it can be neither removed nor turned off", async () => {
  await render({ enabled: true, mandatory: true, devices: [device(1, "Phone")] });

  expect(container.textContent).toContain("Phone");
  expect(container.textContent).toContain("required for your account");
  expect(buttons("Remove")).toHaveLength(0);
  expect(buttons("Turn off")).toHaveLength(0);
  expect(buttons("Add a device")).toHaveLength(1);
});

test("mandatory, two devices: either one can be removed", async () => {
  await render({ enabled: true, mandatory: true, devices: [device(2, "New"), device(1, "Old")] });

  expect(buttons("Remove")).toHaveLength(2);
  expect(buttons("Turn off")).toHaveLength(0);
});

test("optional: as before", async () => {
  await render({ enabled: true, mandatory: false, devices: [device(1, "Phone")] });

  expect(container.textContent).not.toContain("required for your account");
  expect(buttons("Remove")).toHaveLength(1);
  expect(buttons("Turn off")).toHaveLength(1);
});

test("Add a device opens the shared setup steps, and Cancel closes them", async () => {
  await render({ enabled: true, mandatory: true, devices: [device(1, "Phone")] });

  await act(async () => {
    buttons("Add a device")[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  expect(container.querySelector("#setupPassword")).not.toBeNull();

  await act(async () => {
    buttons("Cancel")[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  expect(container.querySelector("#setupPassword")).toBeNull();
  expect(buttons("Add a device")).toHaveLength(1);
});
