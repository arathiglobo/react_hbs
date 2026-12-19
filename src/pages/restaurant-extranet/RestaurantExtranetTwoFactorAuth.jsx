import React from "react";
import TwoFactorAuth from "../Profile/TwoFactorAuth";
import RestaurantExtranetLayout from "./RestaurantExtranetLayout";

/**
 * Google Authenticator setup inside the restaurant portal. Same page as
 * /two-factor-authentication, in the portal's own layout instead of the main
 * TopBar + Sidebar, which restaurant managers don't have.
 */
const Shell = ({ children }) => (
  <RestaurantExtranetLayout>{children}</RestaurantExtranetLayout>
);

const RestaurantExtranetTwoFactorAuth = () => <TwoFactorAuth Shell={Shell} />;

export default RestaurantExtranetTwoFactorAuth;
