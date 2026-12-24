import { useEffect, useState } from "react";
import axiosInstance from "../components/AxiosInstance";
import { getAuthToken, getUserName, getUserRole } from "../utils/authSession";
import { isPartnerRole } from "../config/partnerFeatures";

// const OFF = { enabled: false, platform: false };
const OFF = { enabled: false, platform: false, ledger: false }; // SAAS-LEDGER: and whether the ledger pages are there
let asked = null; // { login, answer }: one request per login, however many pages use this

/**
 * Whether the subscription module is switched on (hbs.saas.module.enabled).
 * Off while loading, on any error and for a backend that does not have it.
 */
export default function useSaasModule() {
  // By login and not by token: a renewed token must not ask again.
  const login = getAuthToken() && !isPartnerRole(getUserRole()) ? `${getUserName()}|${getUserRole()}` : null;
  const [status, setStatus] = useState(OFF);

  useEffect(() => {
    if (!login) {
      setStatus(OFF);
      return undefined;
    }
    let cancelled = false;
    if (!asked || asked.login !== login) {
      const answer = axiosInstance
        .get("/api/saas/module-status")
        // .then((res) => (res?.data?.enabled === true ? { enabled: true, platform: res.data.platform === true } : OFF))
        .then((res) => (res?.data?.enabled === true ? { enabled: true, platform: res.data.platform === true, ledger: res.data.ledger === true } : OFF))
        .catch(() => OFF);
      asked = { login, answer };
    }
    asked.answer.then((s) => {
      if (!cancelled) setStatus(s);
    });
    return () => {
      cancelled = true;
    };
  }, [login]);

  return status;
}
