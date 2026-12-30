// Loads the agents of every agent dropdown.
//
// The list is downloaded once and shared: a page opened within two minutes of
// another gets it at once, and pages asking at the same moment share a single
// request. It is loaded again after an agent is changed in this tab, for
// another login, and after a page refresh.
import axiosInstance from "../components/AxiosInstance";
import { cacheAgentList, getCachedAgentList } from "./agentListCache";
import { getUserName, getUserRole } from "./authSession";
import { AGENT_LIST_LIMIT } from "./agentOptions";

const request = async (activeOnly) => {
  // view=dropdown: only the id, names, city and country. A backend without it
  // ignores it and sends the full records, up to `limit`.
  const params = { view: "dropdown", limit: AGENT_LIST_LIMIT };
  if (activeOnly) params.activeOnly = true;
  const response = await axiosInstance.get("/api/agent", { params });
  return { data: Array.isArray(response?.data) ? response.data : [] };
};

// No answer (network, timeout) or a server error may pass; a refusal won't.
const worthRetrying = (error) => !error?.response || error.response.status >= 500;

const load = async (activeOnly) => {
  try {
    return await request(activeOnly);
  } catch (error) {
    if (!worthRetrying(error)) throw error;
    return request(activeOnly);
  }
};

/**
 * Resolves to { data: agents }, like the axios call it replaces.
 * activeOnly: leave out Inactive agents (new-booking pages).
 */
export const fetchAgentList = ({ activeOnly = false } = {}) => {
  // Part of the key, so a list never carries over to another login in the tab.
  const key = [getUserName(), getUserRole(), activeOnly].join("|");
  const cached = getCachedAgentList(key);
  if (cached) return cached;
  const promise = load(activeOnly);
  cacheAgentList(key, promise);
  return promise;
};
