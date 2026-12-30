import React, { useMemo } from "react";
import Select from "react-select";
import { agentFilterOption, buildAgentOptions } from "../utils/agentOptions";
import { agentListState } from "../utils/agentListCache";

/**
 * The agent dropdown used across the app: type to search by name, city or
 * country, listed A–Z, each agent with its "City, Country" underneath. The
 * closed box shows both on one line, so it keeps its height.
 *
 * Agent JSON shape: rows of /api/agent (id, companyName, provinceName = city,
 * countryName) — see utils/agentOptions.js.
 *
 * Props:
 *   agents  — array of agent records as returned by /api/agent
 *   value   — currently-selected agent id (string or number, or "")
 *   onChange(id) — called with the picked id as text ("" when cleared)
 *   placeholder — text shown when nothing is selected
 *   isInvalid   — paints the control with the bootstrap invalid border
 *   variant     — "search" (default): the 42px box of the new-booking search
 *                 pages. "form": wears the page's own .form-select class, so
 *                 it matches the native fields beside it.
 *   size="sm"   — with "form": the .form-select-sm size
 *   controlClassName — with "form": extra class for the box
 *   inputId, isDisabled, isLoading, onFocus — as in react-select
 */
const SEARCH_STYLES = {
  // Option rows sit in a body-level portal so the menu floats above sticky
  // bars / scroll containers and is never clipped.
  menu: (base) => ({ ...base, zIndex: 5 }),
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
};

// "form" variant: .form-select supplies the padding, border and chevron;
// these styles only lay out react-select's inner parts.
const formStyles = (isInvalid, size) => ({
  control: (base, { isFocused, isDisabled }) => ({
    display: "flex",
    alignItems: "center",
    cursor: "pointer",
    ...(isFocused &&
      !isInvalid && {
        borderColor: "var(--mt-red)",
        boxShadow: "0 0 0 .2rem rgba(247, 94, 0, .14)",
      }),
    ...(isDisabled && { backgroundColor: "var(--bs-secondary-bg)" }),
  }),
  valueContainer: (base) => ({ ...base, padding: 0 }),
  input: (base) => ({ ...base, margin: 0, padding: 0, color: "inherit" }),
  placeholder: (base) => ({
    ...base,
    margin: 0,
    color: "inherit",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  }),
  singleValue: (base) => ({ ...base, margin: 0, color: "inherit" }),
  clearIndicator: (base) => ({ ...base, padding: "0 8px" }),
  menu: (base) => ({
    ...base,
    ...(size === "sm" && { fontSize: "0.875rem" }),
  }),
  menuPortal: (base) => ({ ...base, zIndex: 9999 }),
});

const FORM_COMPONENTS = {
  DropdownIndicator: null,
  IndicatorSeparator: null,
  LoadingIndicator: null,
};

const formTheme = (theme) => ({
  ...theme,
  colors: {
    ...theme.colors,
    primary: "var(--bs-primary)",
    primary25: "rgba(247, 94, 0, .12)",
    primary50: "rgba(247, 94, 0, .25)",
  },
});

export const formatAgentOption = ({ label, location }, { context } = {}) =>
  context === "value" ? (
    <span title={location ? `${label} - ${location}` : label}>
      <span className="fw-semibold">{label}</span>
      {location && <span className="text-muted ms-2 small">{location}</span>}
    </span>
  ) : (
    <div>
      <div className="fw-semibold">{label}</div>
      {location && <div className="text-muted small">{location}</div>}
    </div>
  );

// Same content in the weight of the native fields beside it.
const formatFormOption = ({ label, location }, { context } = {}) =>
  context === "value" ? (
    <span title={location ? `${label} - ${location}` : label}>
      {label}
      {location && <span className="text-muted small ms-2">{location}</span>}
    </span>
  ) : (
    <>
      <div>{label}</div>
      {location && <div className="text-muted small">{location}</div>}
    </>
  );

// An empty dropdown says why: still loading, or the load failed. It used to
// say "No agents found" in both cases.
const emptyMessage = (hasAgents) => {
  const state = hasAgents ? "" : agentListState();
  if (state === "loading") return "Loading agents...";
  if (state === "failed") return "Agents could not be loaded. Please refresh the page.";
  return "No agents found";
};

export default function AgentSelect({
  agents = [],
  value = "",
  onChange,
  placeholder = "Select Agent",
  isInvalid = false,
  variant = "search",
  size,
  controlClassName = "",
  inputId,
  isDisabled = false,
  isLoading = false,
  onFocus,
}) {
  // Build the option list once per `agents` array, not on every render.
  // react-select resets the highlighted row to the first option whenever
  // `options` is a new array whose objects don't include the hovered one.
  // Pages that re-render often (e.g. HotelSearch's 100 ms typing
  // placeholder) made the hover highlight flicker between the hovered row
  // and the first row.
  const options = useMemo(() => buildAgentOptions(agents), [agents]);
  const selectedId = value == null ? "" : String(value);
  const selected =
    (selectedId && options.find((o) => o.value === selectedId)) || null;

  const isForm = variant === "form";
  const look = isForm
    ? {
        // On the wrapper too, so a following .invalid-feedback is shown.
        className: isInvalid ? "is-invalid" : undefined,
        classNames: {
          control: () =>
            [
              "form-select",
              size === "sm" && "form-select-sm",
              isInvalid && "is-invalid",
              controlClassName,
            ]
              .filter(Boolean)
              .join(" "),
        },
        components: FORM_COMPONENTS,
        styles: formStyles(isInvalid, size),
        theme: formTheme,
        formatOptionLabel: formatFormOption,
      }
    : {
        styles: {
          ...SEARCH_STYLES,
          control: (base) => ({
            ...base,
            minHeight: 42,
            borderRadius: 8,
            borderColor: isInvalid ? "#dc3545" : base.borderColor,
            boxShadow: isInvalid
              ? "0 0 0 0.15rem rgba(220,53,69,.15)"
              : base.boxShadow,
          }),
        },
        formatOptionLabel: formatAgentOption,
      };

  return (
    <Select
      classNamePrefix="agent-select"
      inputId={inputId}
      placeholder={placeholder}
      isClearable
      isDisabled={isDisabled}
      isLoading={isLoading}
      value={selected}
      options={options}
      onChange={(opt) => onChange && onChange(opt ? opt.value : "")}
      onFocus={onFocus}
      filterOption={agentFilterOption}
      noOptionsMessage={() => emptyMessage(options.length > 0)}
      menuPortalTarget={typeof document !== "undefined" ? document.body : undefined}
      menuPosition="fixed"
      {...look}
    />
  );
}
