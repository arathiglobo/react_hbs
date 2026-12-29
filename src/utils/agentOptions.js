// One place for how every agent dropdown lists agents: A–Z by name, with the
// agent's city and country, searchable by all three. Used by
// components/AgentSelect.jsx and by the few pages with their own control.

// GET /api/agent returns only the first 100 agents unless a limit is sent.
export const AGENT_LIST_LIMIT = 10000;
export const AGENT_LIST_URL = `/api/agent?limit=${AGENT_LIST_LIMIT}`;
// New-booking pickers: agents set to Inactive are left out.
export const ACTIVE_AGENT_LIST_URL = `/api/agent?activeOnly=true&limit=${AGENT_LIST_LIMIT}`;

// Any stored value (number, null, ...) as trimmed text, so one odd row can
// never break a dropdown.
const text = (value) => (value == null ? "" : String(value).trim());

export const agentLabel = (agent) =>
  text(agent?.companyName) ||
  text(agent?.agentName) ||
  text(agent?.name) ||
  [text(agent?.firstName), text(agent?.lastName)].filter(Boolean).join(" ") ||
  `Agent #${text(agent?.id) || "?"}`;

// "City, Country". The City chosen on the agent's registration form is saved
// as its province, so provinceName is the city; placeName is only an optional
// area inside it. A part that isn't registered is left out, never guessed.
export const agentLocation = (agent) =>
  [
    text(agent?.provinceName) || text(agent?.province?.name),
    text(agent?.countryName) || text(agent?.country?.name),
  ]
    .filter(Boolean)
    .join(", ");

const compareText = (a, b) =>
  a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

// Agent rows -> [{ value, id, label, location }], A–Z by name regardless of
// letter case; agents sharing a name are ordered by location. `value` is the
// id as text, `id` is the id as the server sent it.
export const buildAgentOptions = (agents) =>
  (Array.isArray(agents) ? agents : [])
    .filter(Boolean)
    .map((agent) => ({
      value: text(agent.id),
      id: agent.id,
      label: agentLabel(agent),
      location: agentLocation(agent),
    }))
    .sort(
      (a, b) =>
        compareText(a.label, b.label) || compareText(a.location, b.location),
    );

// Letter case, accents, commas and extra spaces don't matter in a search.
const searchable = (value) =>
  text(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[,\s]+/g, " ")
    .trim();

export const matchesAgentSearch = (label, location, input) =>
  searchable(`${text(label)} ${text(location)}`).includes(searchable(input));

// react-select's filterOption.
export const agentFilterOption = (option, input) =>
  matchesAgentSearch(option?.data?.label, option?.data?.location, input);
