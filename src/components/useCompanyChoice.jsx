import React, { useRef, useState } from "react";
import ChooseCompanyModal, { needsCompanyChoice } from "./ChooseCompanyModal";

// SAAS-TENANT-BATCH4B: sends a "create" request; only when the server asks which
// company the new record belongs to (isolation on, platform administrator) does
// it open the company window and send the request again with the choice.
// send(companyId) gets undefined the first time. Closing the window gives null.
const useCompanyChoice = ({ text, confirmLabel = "Save" } = {}) => {
  const [open, setOpen] = useState(false);
  const answer = useRef(null);

  const settle = (companyId) => {
    setOpen(false);
    answer.current?.(companyId);
    answer.current = null;
  };

  const withCompany = async (send) => {
    try {
      return await send(undefined);
    } catch (err) {
      if (!needsCompanyChoice(err)) throw err;
    }
    const companyId = await new Promise((resolve) => {
      answer.current = resolve;
      setOpen(true);
    });
    return companyId ? send(companyId) : null;
  };

  const companyModal = (
    <ChooseCompanyModal show={open} text={text} confirmLabel={confirmLabel} onClose={() => settle(null)} onConfirm={settle} />
  );
  return { withCompany, companyModal };
};

export default useCompanyChoice;
