import { useEffect, useState } from "react";
import { Form } from "react-bootstrap";
import axiosInstance from "../AxiosInstance";
import AgentSelect from "../AgentSelect";
import { AGENT_LIST_URL } from "../../utils/agentOptions";

// Agent filter of the report pages. onChange gets the agent id, or "" when
// the filter is cleared.
export default function Agent({ value, onChange }) {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    axiosInstance
      .get(AGENT_LIST_URL)
      .then((res) => {
        if (!cancelled) setAgents(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Form.Group>
      <Form.Label>Agent</Form.Label>
      <AgentSelect
        variant="form"
        size="sm"
        agents={agents}
        value={value}
        onChange={onChange}
        isLoading={loading}
      />
    </Form.Group>
  );
}
