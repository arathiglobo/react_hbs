// The agent lists already loaded in this tab, shared by every agent dropdown.
// Kept apart from utils/agentList.js so AxiosInstance can clear it without a
// circular import.

const KEEP_MS = 2 * 60 * 1000;
const lists = new Map(); // key -> { promise, loadedAt, state }

export const getCachedAgentList = (key) => {
  const entry = lists.get(key);
  if (!entry || entry.state === "failed") return null;
  if (entry.state === "loaded" && Date.now() - entry.loadedAt > KEEP_MS) return null;
  return entry.promise;
};

export const cacheAgentList = (key, promise) => {
  const entry = { promise, loadedAt: 0, state: "loading" };
  lists.set(key, entry);
  promise.then(
    () => {
      entry.state = "loaded";
      entry.loadedAt = Date.now();
    },
    () => {
      entry.state = "failed";
    },
  );
};

export const clearAgentListCache = () => lists.clear();

// "loading", "failed" or "" — what an empty agent dropdown should say.
export const agentListState = () => {
  const states = [...lists.values()].map((entry) => entry.state);
  if (states.includes("loading")) return "loading";
  return states.includes("failed") ? "failed" : "";
};

// Adding, editing, approving, (de)activating or deleting an agent.
const AGENT_CHANGE = /\/api\/agent(-external-register)?([/?]|$)/;

export const clearAgentListCacheAfter = (config) => {
  const method = String(config?.method || "get").toLowerCase();
  if (method !== "get" && AGENT_CHANGE.test(String(config?.url || ""))) clearAgentListCache();
};
