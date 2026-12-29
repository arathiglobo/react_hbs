import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import axiosInstance from "../../../components/AxiosInstance";
import OfflineBookingEdit from "./OfflineBookingEdit";

jest.mock("../../../components/AxiosInstance", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));
jest.mock("../../../components/Sidebar", () => ({ __esModule: true, default: () => null }));
jest.mock("../../../components/TopBar", () => ({ __esModule: true, default: () => null }));
jest.mock("../../../components/AdvertisementCarousel", () => ({ __esModule: true, default: () => null }));
jest.mock("../../../components/AgentCreditBalance", () => ({ __esModule: true, default: () => null }));
jest.mock("../../../components/AgentBalanceDisplay", () => ({ __esModule: true, default: () => null }));
jest.mock("../../../hooks/useOperatorLocation", () => ({ __esModule: true, default: () => "" }));
jest.mock("./OfflineHotel", () => ({ __esModule: true, default: () => null }));
jest.mock("react-hot-toast", () => ({
  __esModule: true,
  toast: { error: jest.fn(), success: jest.fn() },
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const booking = {
  supplierMainBasicId: 86,
  invoiceNumber: "INV-GLB-0086",
  statusCode: "ON_REQUEST",
  editBlockedReason: null,
  agentId: 18,
  agentName: "Globo",
  employeeId: 4,
  bookingDoneBy: "Ouzeph",
  customerName: "Mr Test",
  refNo: "REF1",
  currency: "AED",
  orderNote: "Late arrival",
  cancellationDeadline: "2099-12-31 18:00",
  rooms: [{ adults: 2, children: 1, childAges: [0], childNames: ["Sam"] }],
};
const line = { id: 7, supplierType: "VISA", description: "Visa", quantity: 1, sellingPrice: 100, subTotal: 100 };

describe("Edit Offline Booking", () => {
  let host;
  let root;
  let details;

  beforeEach(() => {
    sessionStorage.clear();
    sessionStorage.setItem("userRole", "ADMIN");
    sessionStorage.setItem("currentActiveRole", "ADMIN");
    details = booking;
    axiosInstance.get.mockReset();
    axiosInstance.post.mockReset();
    axiosInstance.post.mockResolvedValue({ status: 200, data: {} });
    axiosInstance.get.mockImplementation((url) => {
      if (url.endsWith("/86/details")) return Promise.resolve({ data: { booking: details } });
      if (url.includes("/offline-booking/list/")) return Promise.resolve({ data: [line] });
      return Promise.resolve({ data: [] });
    });
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    sessionStorage.clear();
  });

  const render = async () => {
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/booking-details/offline-booking/86/edit"]}>
          <Routes>
            <Route path="/booking-details/offline-booking/:id/edit" element={<OfflineBookingEdit />} />
            <Route path="/booking-details/offline-booking/:id" element={<div>DETAILS PAGE</div>} />
          </Routes>
        </MemoryRouter>,
      );
    });
    await act(async () => {});
  };

  const button = (text) =>
    Array.from(host.querySelectorAll("button")).find((b) => b.textContent.trim() === text);
  const click = (el) => act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));

  test("loads the booking and saves it back without submitting it again", async () => {
    await render();

    expect(host.textContent).toContain("Edit Offline Booking INV-GLB-0086");
    expect(host.textContent).toContain("2 adults, 1 child");
    expect(host.querySelector("textarea").value).toBe("Late arrival");
    expect(host.querySelector('input[type="datetime-local"]').value).toBe("2099-12-31T18:00");

    await click(button("Save Changes"));

    expect(axiosInstance.post).toHaveBeenCalledTimes(1);
    expect(axiosInstance.post).toHaveBeenCalledWith("/api/v1/offline-booking/86/save-changes", {
      commonOrderNote: "Late arrival",
      cancellationDeadline: "2099-12-31T18:00",
    });
    expect(host.textContent).toBe("DETAILS PAGE");
  });

  test("a confirmed booking can be saved until it is reconfirmed, keeping its past deadline", async () => {
    details = {
      ...booking,
      statusCode: "CONFIRMED",
      awaitingReconfirm: true,
      cancellationDeadline: "2020-01-01 10:00",
    };
    await render();
    expect(host.textContent).toContain("This booking is confirmed, so the agent has been charged");

    await click(button("Save Changes"));

    expect(axiosInstance.post).toHaveBeenCalledWith("/api/v1/offline-booking/86/save-changes", {
      commonOrderNote: "Late arrival",
      cancellationDeadline: "2020-01-01T10:00",
    });
    expect(host.textContent).toBe("DETAILS PAGE");
  });

  test("a reconfirmed booking goes back to its details page", async () => {
    details = { ...booking, statusCode: "CONFIRMED", awaitingReconfirm: false, editBlockedReason: "already reconfirmed" };
    await render();
    expect(host.textContent).toBe("DETAILS PAGE");
    expect(axiosInstance.post).not.toHaveBeenCalled();
  });
});
