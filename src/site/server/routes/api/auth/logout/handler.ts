import type {
  RequestHandler,
  PageServerLoad,
  LayoutServerLoad,
  Actions,
} from "../../../../context.ts";
import { clearSession, readCookie } from "../../../../domain/auth.ts";
import { json, sha256 } from "../../../../domain/db.ts";
import {
  corridoraRequest,
  isSignInToken,
} from "../../../../domain/corridora-auth.ts";

export const POST: RequestHandler = async ({ request, platform }) => {
  if (!platform?.env.DB) return json({ ok: true });
  const token = readCookie(request, "freebin_session");
  if (token) {
    const session = await platform.env.DB.prepare(
      "SELECT corridora_token AS corridoraToken FROM sessions WHERE token_hash = ?",
    )
      .bind(await sha256(token))
      .first<{ corridoraToken: string | null }>();
    if (isSignInToken(session?.corridoraToken)) {
      try {
        await corridoraRequest(platform.env, request, "session", {
          method: "DELETE",
          headers: { authorization: `Bearer ${session.corridoraToken}` },
        });
      } catch {
        /* Local sign-out succeeds even while Corridora is unavailable. */
      }
    }
  }
  const cookie = await clearSession(platform.env.DB, request);
  return json({ ok: true }, { headers: { "set-cookie": cookie } });
};
