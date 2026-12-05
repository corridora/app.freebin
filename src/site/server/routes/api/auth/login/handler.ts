import type { RequestHandler } from "../../../../context.ts";
import {
  corridoraOrigin,
  newSignInToken,
  privateRedirect,
  signInChallenge,
  signInCookie,
  signInReturnPath,
} from "../../../../domain/corridora-auth.ts";
import { json, sha256 } from "../../../../domain/db.ts";

export const HEAD: RequestHandler = () =>
  new Response(null, {
    status: 405,
    headers: { allow: "GET, POST", "cache-control": "private, no-store" },
  });

export const GET: RequestHandler = async ({ request, url, platform }) => {
  const returnTo = signInReturnPath(url.searchParams.get("returnTo"));
  const intent = url.searchParams.get("intent");
  if (
    !returnTo ||
    url.searchParams.getAll("returnTo").length > 1 ||
    url.searchParams.getAll("intent").length > 1 ||
    (intent !== null && intent !== "signup") ||
    url.searchParams.getAll("termsAccepted").length !== 1 ||
    url.searchParams.get("termsAccepted") !== "true" ||
    [...url.searchParams.keys()].some(
      (key) => !["returnTo", "termsAccepted", "intent"].includes(key),
    )
  ) {
    return json(
      {
        error:
          "Accept the Freebin Terms and Conditions before continuing to Corridora",
      },
      { status: 400 },
    );
  }
  const dashboard = corridoraOrigin(
    platform.env.CORRIDORA_DASHBOARD_URL,
    "https://app.corridora.ai",
  );
  const verifier = newSignInToken();
  const continuation = new URL("/freebin/auth/continue", dashboard);
  continuation.search = new URLSearchParams({
    origin: new URL(request.url).origin,
    challenge: await signInChallenge(verifier),
    returnTo,
  }).toString();
  const destination = new URL(
    intent === "signup" ? "/signup" : "/login",
    dashboard,
  );
  if (intent === "signup") destination.searchParams.set("product", "freebin");
  destination.searchParams.set(
    "redirect",
    continuation.pathname + continuation.search,
  );
  return privateRedirect(destination.href, [
    signInCookie(
      JSON.stringify({
        verifier,
        returnToHash: await sha256(returnTo),
        createdAt: Date.now(),
      }),
    ),
  ]);
};

export const POST: RequestHandler = async () =>
  json(
    {
      error:
        "Login is managed by Corridora. Continue with Corridora from the Freebin account page.",
      loginUrl: "/account",
    },
    { status: 409 },
  );
