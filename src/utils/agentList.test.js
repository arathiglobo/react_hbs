import axiosInstance from "../components/AxiosInstance";
import { fetchAgentList } from "./agentList";
import { agentListState, clearAgentListCache, clearAgentListCacheAfter } from "./agentListCache";

jest.mock("../components/AxiosInstance", () => ({ __esModule: true, default: { get: jest.fn() } }));

const AGENTS = [{ id: 1, companyName: "Globo" }];

beforeEach(() => {
  clearAgentListCache();
  sessionStorage.clear();
  sessionStorage.setItem("UserName", "admin");
  axiosInstance.get.mockReset();
  axiosInstance.get.mockResolvedValue({ data: AGENTS });
});

test("pages share one request", async () => {
  const [a, b] = await Promise.all([
    fetchAgentList({ activeOnly: true }),
    fetchAgentList({ activeOnly: true }),
  ]);
  await fetchAgentList({ activeOnly: true });
  expect(a.data).toEqual(AGENTS);
  expect(b.data).toEqual(AGENTS);
  expect(axiosInstance.get).toHaveBeenCalledTimes(1);
  expect(axiosInstance.get).toHaveBeenCalledWith("/api/agent", {
    params: { view: "dropdown", limit: 10000, activeOnly: true },
  });
});

test("another login never gets the previous login's list", async () => {
  await fetchAgentList();
  sessionStorage.setItem("UserName", "someone.else");
  await fetchAgentList();
  expect(axiosInstance.get).toHaveBeenCalledTimes(2);
});

test("changing an agent reloads the list, reading one does not", async () => {
  await fetchAgentList();
  clearAgentListCacheAfter({ method: "get", url: "/api/agent/1" });
  clearAgentListCacheAfter({ method: "post", url: "/api/agent-credit-limit/1" });
  await fetchAgentList();
  expect(axiosInstance.get).toHaveBeenCalledTimes(1);
  clearAgentListCacheAfter({ method: "patch", url: "/api/agent/1/status" });
  await fetchAgentList();
  expect(axiosInstance.get).toHaveBeenCalledTimes(2);
});

test("a failure is retried once and never kept", async () => {
  axiosInstance.get.mockRejectedValueOnce(new Error("timeout"));
  expect((await fetchAgentList()).data).toEqual(AGENTS);
  expect(axiosInstance.get).toHaveBeenCalledTimes(2);

  clearAgentListCache();
  axiosInstance.get.mockRejectedValue({ response: { status: 403 } });
  await expect(fetchAgentList()).rejects.toEqual({ response: { status: 403 } });
  expect(axiosInstance.get).toHaveBeenCalledTimes(3);
  expect(agentListState()).toBe("failed");

  axiosInstance.get.mockResolvedValue({ data: AGENTS });
  expect((await fetchAgentList()).data).toEqual(AGENTS);
});
