import type {
  RequestHandler,
  PageServerLoad,
  LayoutServerLoad,
  Actions,
} from "../context.ts";
import { getUser, isAdminEmail } from "../domain/auth.ts";
import { getOrganizations } from "../domain/workspace.ts";
import { accountManagementUrl } from "../domain/corridora-auth.ts";
import { sha256 } from "../domain/db.ts";

export const load: LayoutServerLoad = async ({
  platform,
  request,
  setHeaders,
}) => {
  const commit = process.env.FREEBIN_GIT_COMMIT || "";
  const appVersion = commit.slice(0, 7) || null;
  const appVersionUrl = commit
    ? `https://github.com/corridora/freebin/commit/${commit}`
    : null;
  if (!platform?.env.DB)
    return { headerUser: null, headerBins: [], appVersion, appVersionUrl };

  const user = await getUser(platform.env.DB, request);
  if (!user)
    return { headerUser: null, headerBins: [], appVersion, appVersionUrl };
  setHeaders({ "cache-control": "private, no-store" });

  const bins = await platform.env.DB.prepare(
    `
    SELECT id, name FROM bins
    WHERE user_id = ?
    ORDER BY created_at DESC
  `,
  )
    .bind(user.id)
    .all<{ id: string; name: string }>();

  return {
    headerUser: {
      id: user.id,
      email: user.email,
      avatarUrl: `https://gravatar.com/avatar/${await sha256(user.email.trim().toLowerCase())}?s=64&d=identicon`,
      profileHref: accountManagementUrl(platform.env),
      isAdmin: isAdminEmail(user.email, platform.env.ADMIN_EMAILS),
    },
    headerBins: bins.results,
    headerOrganizations: getOrganizations(request).map(({ id, name }) => ({
      id,
      name,
    })),
    appVersion,
    appVersionUrl,
  };
};
