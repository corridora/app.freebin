import type { RequestHandler } from "../../../../context.ts";
import {
  clearSession,
  createSession,
  readCookie,
} from "../../../../domain/auth.ts";
import {
  corridoraRequest,
  isSignInToken,
  privateRedirect,
  provisionCorridoraUser,
  readCorridoraIdentity,
  SIGN_IN_COOKIE,
  sessionCheckCookie,
  signInCookie,
  signInReturnPath,
} from "../../../../domain/corridora-auth.ts";
import { json, sha256 } from "../../../../domain/db.ts";

export const HEAD: RequestHandler = () =>
  new Response(null, {
    status: 405,
    headers: { allow: "GET", "cache-control": "private, no-store" },
  });

export const GET: RequestHandler = async ({ request, url, platform }) => {
  if (!platform?.env.DB)
    return json({ error: "Database unavailable" }, { status: 503 });
  const code = url.searchParams.get("code");
  const returnTo = signInReturnPath(url.searchParams.get("returnTo"));
  let state: {
    verifier?: unknown;
    returnToHash?: unknown;
    createdAt?: unknown;
    passive?: unknown;
  };
  try {
    state = JSON.parse(readCookie(request, SIGN_IN_COOKIE));
  } catch {
    state = {};
  }
  const anonymous =
    state?.passive === true &&
    url.searchParams.get("error") === "login_required" &&
    !url.searchParams.has("code");
  if (
    url.searchParams.size !== 2 ||
    (url.searchParams.getAll("code").length !== 1 && !anonymous) ||
    url.searchParams.getAll("returnTo").length !== 1 ||
    (!isSignInToken(code) && !anonymous) ||
    !isSignInToken(state?.verifier) ||
    !returnTo ||
    state.returnToHash !== (await sha256(returnTo)) ||
    typeof state.createdAt !== "number" ||
    state.createdAt > Date.now() ||
    Date.now() - state.createdAt > 900_000
  ) {
    return json(
      {
        error:
          "This sign-in link expired or is invalid. Return to /account and sign in again.",
      },
      {
        status: 400,
        headers: { "set-cookie": signInCookie("", 0) },
      },
    );
  }
  if (anonymous) {
    const destination = returnTo === "/manage" ? "/account" : returnTo;
    return privateRedirect(destination, [
      signInCookie("", 0),
      await sessionCheckCookie(destination),
    ]);
  }
  const response = await corridoraRequest(platform.env, request, "exchange", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      origin: url.origin,
      code,
      verifier: state.verifier,
    }),
  });
  if (!response.ok)
    return json(
      {
        error:
          response.status >= 500
            ? "Corridora sign-in is temporarily unavailable"
            : "This sign-in link expired or your Corridora account cannot sign in. Check your account at app.corridora.ai.",
      },
      {
        status: response.status >= 500 ? 503 : 400,
        headers: { "set-cookie": signInCookie("", 0) },
      },
    );
  const identity = await readCorridoraIdentity(response);
  if (!identity.token)
    return json(
      { error: "Corridora returned an invalid session" },
      { status: 503 },
    );
  const user = await provisionCorridoraUser(
    platform.env.DB,
    identity.user,
    readCookie(request, "freebin_session"),
  );
  await clearSession(platform.env.DB, request);
  const session = await createSession(platform.env.DB, user.id, {
    token: identity.token,
    expiresAt: identity.expiresAt,
  });
  return privateRedirect(returnTo, [session.cookie, signInCookie("", 0)]);
};
