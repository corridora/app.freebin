import { expect, type APIRequestContext } from "@playwright/test";

export const freebinOrigin = new URL(
  process.env.FREEBIN_TEST_URL || "http://localhost:8788",
).origin;
export const corridoraOrigin =
  process.env.CORRIDORA_TEST_URL || "http://127.0.0.1:8790";

export async function createCorridoraUser(
  request: APIRequestContext,
  email: string,
  emailVerified = true,
) {
  const response = await request.post(`${corridoraOrigin}/__test/users`, {
    data: { email, emailVerified },
  });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).user as {
    id: string;
    email: string;
    emailVerified: boolean;
  };
}

export async function beginCorridoraLogin(
  request: APIRequestContext,
  returnTo = "/account",
) {
  const start = new URL(
    `${process.env.FREEBIN_TEST_MOUNT || ""}/api/auth/login`,
    freebinOrigin,
  );
  start.searchParams.set("termsAccepted", "true");
  start.searchParams.set("returnTo", returnTo);
  const response = await request.get(start.href, { maxRedirects: 0 });
  expect([302, 303], await response.text()).toContain(response.status());
  const login = new URL(response.headers().location, freebinOrigin);
  expect(login.origin).toBe(corridoraOrigin);
  expect(login.pathname).toBe("/login");
  const continuation = new URL(
    login.searchParams.get("redirect")!,
    corridoraOrigin,
  );
  expect(continuation.pathname).toBe("/freebin/auth/continue");
  return { response, login, continuation };
}

export async function issueCorridoraCode(
  request: APIRequestContext,
  userId: string,
  continuation: URL,
) {
  const response = await request.post(`${corridoraOrigin}/__test/authorize`, {
    data: {
      userId,
      origin: continuation.searchParams.get("origin"),
      challenge: continuation.searchParams.get("challenge"),
      returnTo: continuation.searchParams.get("returnTo") || "/account",
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()) as { code: string; callbackUrl: string };
}

export async function loginWithCorridora(
  request: APIRequestContext,
  email: string,
  returnTo = "/account",
) {
  const user = await createCorridoraUser(request, email);
  const { continuation } = await beginCorridoraLogin(request, returnTo);
  const authorization = await issueCorridoraCode(
    request,
    user.id,
    continuation,
  );
  const response = await request.get(authorization.callbackUrl, {
    maxRedirects: 0,
  });
  expect([302, 303], await response.text()).toContain(response.status());
  expect(new URL(response.headers().location, freebinOrigin).pathname).toBe(
    new URL(returnTo, freebinOrigin).pathname,
  );
  return user;
}
