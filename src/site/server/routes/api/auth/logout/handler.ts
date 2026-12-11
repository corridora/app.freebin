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
  sessionCheckCookie,
} from "../../../../domain/corridora-auth.ts";
import { HttpError } from "../../../../http.ts";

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
      const response = await corridoraRequest(
        platform.env,
        request,
        "session",
        {
          method: "DELETE",
          headers: { authorization: `Bearer ${session.corridoraToken}` },
        },
      );
      if (!response.ok && response.status !== 401)
        throw new HttpError(
          503,
          "Sign-out is temporarily unavailable. Please try again.",
        );
    }
  }
  const cookie = await clearSession(platform.env.DB, request);
  const headers = new Headers();
  headers.append("set-cookie", cookie);
  // Central logout already proved there is no session to resume on the next page.
  headers.append("set-cookie", await sessionCheckCookie("/account"));
  return json({ ok: true }, { headers });
};
