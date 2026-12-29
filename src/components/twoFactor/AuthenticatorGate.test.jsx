// Google Authenticator is mandatory: after signing in, a login without one gets
// a window it cannot close, and the page behind it does not open.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";

import axiosInstance from "../AxiosInstance";
import AuthenticatorGate from "./AuthenticatorGate";
import { getAuthToken, isAuthenticatorReady, setAuthSession } from "../../utils/authSession";
import { AUTHENTICATOR_REQUIRED_EVENT } from "../../utils/twoFactorAccess";

jest.mock("../AxiosInstance", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const TITLE = "Set up Google Authenticator";

const notSetUp = { mandatory: true, enabled: false, devices: [] };
const setUp = { mandatory: true, enabled: true, devices: [{ id: 1, deviceName: "Phone" }] };

const signIn = (roles, username = "agent.main") =>
  setAuthSession({ token: "synthetic-token", roles, username });

const status = (data) => axiosInstance.get.mockResolvedValue({ data });

/** A page of the app that would lose what was typed if it were mounted again. */
const Page = () => {
  const [clicks, setClicks] = useState(0);
  return (
    <button id="page" onClick={() => setClicks(clicks + 1)}>
      page {clicks}
    </button>
  );
};

const LoginPage = () => {
  const navigate = useNavigate();
  return (
    <button
      id="login"
      onClick={() => {
        signIn(["AGENT"]);
        navigate("/agentDashboard");
      }}
    >
      login page
    </button>
  );
};

let container;
let root;

beforeEach(() => {
  sessionStorage.clear();
  axiosInstance.post.mockResolvedValue({ data: {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  sessionStorage.clear();
});

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const open = async (path) => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <AuthenticatorGate>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="*" element={<Page />} />
          </Routes>
        </AuthenticatorGate>
      </MemoryRouter>,
    );
  });
  await flush();
};

const text = () => document.body.textContent;
const page = () => container.querySelector("#page");
const button = (label) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === label);

const click = async (element) => {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await flush();
};

const type = async (selector, value) => {
  const input = document.querySelector(selector);
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

const submit = async (label) => {
  await act(async () => {
    button(label)
      .closest("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await flush();
};

const completeSetup = async () => {
  axiosInstance.post.mockImplementation(async (url) =>
    url === "/api/two-factor/setup"
      ? { data: { qrCodeDataUri: "data:image/png;base64,AAAA", manualEntryKey: "ABCDEFGH" } }
      : { data: {} },
  );
  await type("#setupPassword", "synthetic password");
  await type("#setupDeviceName", "Phone");
  await submit("Continue");
  await type("#setupCode", "123456");
  await submit("Confirm device");
};

describe("a login without Google Authenticator", () => {
  it.each(["ADMIN", "AGENT", "SUB_USER", "STAFF", "EXTRANET", "RESTAURANT_EXTRANET", "SUPPLIER", "DMC"])(
    "%s gets the setup window and not the page",
    async (role) => {
      signIn([role]);
      status(notSetUp);

      await open("/agentDashboard");

      expect(axiosInstance.get).toHaveBeenCalledWith("/api/two-factor/status");
      expect(text()).toContain(TITLE);
      expect(page()).toBeNull();
    },
  );

  test("the window cannot be closed, only logged out of", async () => {
    signIn(["AGENT"]);
    status(notSetUp);
    await open("/agentDashboard");

    expect(document.querySelector(".btn-close")).toBeNull();
    expect(button("Cancel")).toBeUndefined();
    await act(async () => {
      document
        .querySelector(".modal")
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await click(document.querySelector(".modal"));
    expect(text()).toContain(TITLE);
    expect(page()).toBeNull();
    expect(button("Log out")).toBeDefined();
  });

  test("it opens right after signing in, without a page reload", async () => {
    status(notSetUp);
    await open("/login");
    expect(axiosInstance.get).not.toHaveBeenCalled();

    await click(container.querySelector("#login"));

    expect(text()).toContain(TITLE);
    expect(page()).toBeNull();
  });

  test("it opens before the role is picked", async () => {
    signIn(["ADMIN", "STAFF"]);
    status(notSetUp);

    await open("/select-userRole");

    expect(text()).toContain(TITLE);
    expect(page()).toBeNull();
  });

  test("the page opens once the code is confirmed, and is not checked again", async () => {
    signIn(["AGENT"]);
    status(notSetUp);
    await open("/agentDashboard");

    await completeSetup();

    expect(axiosInstance.post).toHaveBeenCalledWith("/api/two-factor/setup", {
      password: "synthetic password",
      deviceName: "Phone",
    });
    expect(axiosInstance.post).toHaveBeenCalledWith("/api/two-factor/verify-setup", { otp: "123456" });
    expect(text()).toContain("Google Authenticator is set up");
    expect(page()).toBeNull();

    await click(button("Continue"));

    expect(page()).not.toBeNull();
    expect(document.querySelector(".modal")).toBeNull();
    expect(isAuthenticatorReady()).toBe(true);
    expect(axiosInstance.get).toHaveBeenCalledTimes(1);
  });

  test("a wrong code keeps the window open and says so", async () => {
    signIn(["AGENT"]);
    status(notSetUp);
    await open("/agentDashboard");
    axiosInstance.post.mockImplementation(async (url) => {
      if (url === "/api/two-factor/setup") return { data: { qrCodeDataUri: "data:image/png;base64,AAAA" } };
      throw Object.assign(new Error("400"), {
        response: { status: 400, data: { message: "Incorrect code." } },
      });
    });

    await type("#setupPassword", "synthetic password");
    await type("#setupDeviceName", "Phone");
    await submit("Continue");
    await type("#setupCode", "000000");
    await submit("Confirm device");

    expect(text()).toContain("Incorrect code.");
    expect(page()).toBeNull();
    expect(isAuthenticatorReady()).toBe(false);

    await click(button("Start again"));
    expect(document.querySelector("#setupPassword")).not.toBeNull();
  });

  test("set up in another tab: this tab carries on when it is used again", async () => {
    signIn(["AGENT"]);
    status(notSetUp);
    await open("/agentDashboard");

    status(setUp);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();

    expect(page()).not.toBeNull();
    expect(document.querySelector(".modal")).toBeNull();
  });
});

describe("everyone else gets straight to the page", () => {
  test("a login that has it set up", async () => {
    signIn(["AGENT"]);
    status(setUp);

    await open("/agentDashboard");

    expect(page()).not.toBeNull();
    expect(text()).not.toContain(TITLE);
  });

  test("a super admin, without even asking the server", async () => {
    signIn(["SUPER_ADMIN"], "boss");

    await open("/superAdminDashboard");

    expect(page()).not.toBeNull();
    expect(axiosInstance.get).not.toHaveBeenCalled();
  });

  test("when the server has made it optional", async () => {
    signIn(["AGENT"]);
    status({ mandatory: false, enabled: false, devices: [] });

    await open("/agentDashboard");

    expect(page()).not.toBeNull();
    expect(text()).not.toContain(TITLE);
  });

  test("the login and registration pages, and visitors", async () => {
    await open("/hotel-register");

    expect(page()).not.toBeNull();
    expect(axiosInstance.get).not.toHaveBeenCalled();
  });
});

test("when the check fails, the page stays closed and it can be tried again", async () => {
  signIn(["AGENT"]);
  axiosInstance.get.mockRejectedValue(new Error("Network Error"));
  await open("/agentDashboard");
  expect(text()).toContain("We could not check your Google Authenticator");
  expect(page()).toBeNull();

  status(setUp);
  await click(button("Try again"));

  expect(page()).not.toBeNull();
});

test("reset while someone is working: the window opens over the page, which keeps its state", async () => {
  signIn(["AGENT"]);
  status(setUp);
  await open("/agentDashboard");
  await click(page());
  expect(page().textContent).toBe("page 1");

  status(notSetUp);
  await act(async () => {
    window.dispatchEvent(new Event(AUTHENTICATOR_REQUIRED_EVENT));
    window.dispatchEvent(new Event(AUTHENTICATOR_REQUIRED_EVENT));
  });
  await flush();

  expect(text()).toContain(TITLE);
  expect(page().textContent).toBe("page 1");

  await completeSetup();
  await click(button("Continue"));

  expect(document.querySelector(".modal")).toBeNull();
  expect(page().textContent).toBe("page 1");
});

test("Log out ends the session on the server and in this tab", async () => {
  // jsdom cannot open another page; it only reports that it was asked to.
  const report = jest.spyOn(console, "error").mockImplementation(() => {});
  signIn(["AGENT"]);
  status(notSetUp);
  await open("/agentDashboard");

  await click(button("Log out"));

  expect(axiosInstance.post).toHaveBeenCalledWith("/auth/logout", {}, { withCredentials: true });
  expect(getAuthToken()).toBeNull();
  report.mockRestore();
});
