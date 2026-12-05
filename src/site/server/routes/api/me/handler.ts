import type {
  RequestHandler,
  PageServerLoad,
  LayoutServerLoad,
  Actions,
} from "../../../context.ts";
import { loadWorkspaceAccount } from "../../../domain/workspace-account.ts";
import { accountManagementUrl } from "../../../domain/corridora-auth.ts";
import { json } from "../../../domain/db.ts";

export const GET: RequestHandler = async ({ request, platform, url }) =>
  json(await loadWorkspaceAccount(platform?.env.DB, request, url));

export const DELETE: RequestHandler = async ({ platform }) =>
  json(
    {
      error: "Account management is handled by Corridora.",
      accountManagementUrl: accountManagementUrl(platform?.env),
    },
    { status: 409 },
  );
