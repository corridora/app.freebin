import type {
  RequestHandler,
  PageServerLoad,
  LayoutServerLoad,
  Actions,
} from "../context.ts";
import { loadWorkspaceAccount } from "../domain/workspace-account.ts";
import { BASE_PATH } from "../../mount-path.js";
import {
  accountManagementUrl,
  continueExistingSession,
  signInReturnPath,
} from "../domain/corridora-auth.ts";

export const load: PageServerLoad = async (event) => {
  const { platform, request, url } = event;
  await continueExistingSession(
    event,
    url.pathname === "/manage"
      ? "/manage"
      : signInReturnPath(url.searchParams.get("returnTo")) || "/account",
  );
  const identityLinks = {
    accountManagementUrl: accountManagementUrl(platform?.env),
    returnTo: signInReturnPath(url.searchParams.get("returnTo")) || "/account",
  };
  const signupsEnabled = ["1", "true", "yes", "on"].includes(
    (platform?.env.SIGNUPS_ENABLED || "").toLowerCase(),
  );
  return {
    ...identityLinks,
    signupsEnabled,
    siteOrigin: url.origin + BASE_PATH,
    ...(await loadWorkspaceAccount(platform?.env.DB, request, url)),
  };
};
