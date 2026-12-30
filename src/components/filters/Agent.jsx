import { useEffect, useState } from "react";
import { Form } from "react-bootstrap";
import AgentSelect from "../AgentSelect";
import { fetchAgentList } from "../../utils/agentList";

// Agent filter of the report pages. onChange gets the agent id, or "" when
// the filter is cleared.
export default function Agent({ value, onChange }) {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchAgentList()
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
