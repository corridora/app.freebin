import { dispatch } from "./server/dispatch";
import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { runWithProviderTelemetry } from "./server/provider-telemetry.js";
import {
  applyResponseSecurity,
  httpsRedirect,
  prepareSecurityRequest,
} from "./server/response-security.js";
import { securityContactResponse } from "./server/security-contact.js";
import { appPath, internalPath, BASE_PATH } from "./mount-path.js";
import { canCachePublicPage, cachePublicPage } from "./server/public-page-cache.js";

const MCP_SCOPES = ["bins:read", "requests:read", "replay:write"];

async function sha256(value) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function createFreebinWorker(frontend) {
  const delegatedRequests = new WeakSet();
  const app = {
    fetch: (request, env, ctx) =>
      dispatch(request, env, ctx, (readers) =>
        frontend(request, env, ctx, readers),
      ),
  };
  const mcpHandler = {
    async fetch(request, env, ctx) {
      delegatedRequests.add(request);
      const props = ctx.props || {};
      const headers = new Headers(request.headers);
      headers.set("x-freebin-mcp-user-id", String(props.userId || ""));
      headers.set("x-freebin-mcp-email", String(props.email || ""));
      headers.set(
        "x-freebin-mcp-scopes",
        Array.isArray(props.scopes) ? props.scopes.join(" ") : "",
      );
      headers.set("x-freebin-mcp-auth-type", String(props.authType || "oauth"));
      if (props.apiToken)
        headers.set("x-freebin-mcp-api-token", String(props.apiToken));
      return app.fetch(new Request(request, { headers }), env, ctx);
    },
  };

  const appHandler = {
    fetch(request, env, ctx) {
      delegatedRequests.add(request);
      return app.fetch(request, env, ctx);
    },
  };

  function oauthProvider(requestOrigin) {
    const requestUrl = new URL(requestOrigin);
    const origin = requestUrl.origin;
    const resource = `${origin}${appPath("/mcp")}`;
    return new OAuthProvider({
      apiRoute: appPath("/mcp"),
      apiHandler: mcpHandler,
      defaultHandler: appHandler,
      authorizeEndpoint: appPath("/oauth/authorize"),
      tokenEndpoint: appPath("/oauth/token"),
      clientRegistrationEndpoint: appPath("/oauth/register"),
      scopesSupported: MCP_SCOPES,
      allowPlainPKCE: false,
      clientIdMetadataDocumentEnabled: true,
      resourceMetadata: {
        resource,
        ...(requestUrl.protocol === "https:"
          ? { authorization_servers: [origin] }
          : {}),
        scopes_supported: ["bins:read", "requests:read"],
        resource_name: "Freebin MCP server",
      },
      async resolveExternalToken({ token, env }) {
        if (!token || token === "freebin_demo_public") return null;
        const user = await env.DB.prepare(
          `SELECT u.id, u.email, k.id AS apiKeyId
        FROM api_keys k JOIN users u ON u.id = k.user_id WHERE k.token_hash = ?`,
        )
          .bind(await sha256(token))
          .first();
        if (!user) return null;
        await env.DB.prepare(
          "UPDATE api_keys SET last_used_at = ? WHERE id = ?",
        )
          .bind(new Date().toISOString(), user.apiKeyId)
          .run();
        return {
          audience: resource,
          props: {
            userId: user.id,
            email: user.email,
            scopes: MCP_SCOPES,
            authType: "api_key",
            apiToken: token,
          },
        };
      },
    });
  }

  return {
    async fetch(request, env, ctx) {
      const redirect = httpsRedirect(request);
      if (redirect) return applyResponseSecurity(request, redirect);
      const assetUrl = new URL(request.url);
      const assetPath = internalPath(assetUrl.pathname);
      if (
        BASE_PATH &&
        assetPath !== assetUrl.pathname &&
        ["GET", "HEAD"].includes(request.method) &&
        (/^\/(?:_app|fonts|images|schemas)\//.test(assetPath) ||
          [
            "/freebin.svg",
            "/freebin.mjs",
            "/theme.js",
            "/openapi.yaml",
          ].includes(assetPath))
      ) {
        return env.ASSETS.fetch(request);
      }
      const securityContact = securityContactResponse(request);
      if (securityContact)
        return applyResponseSecurity(request, securityContact);
      const headers = new Headers(request.headers);
      for (const name of [...headers.keys()])
        if (name.startsWith("x-freebin-mcp-")) headers.delete(name);
      request = new Request(request, { headers });
      const prepared = prepareSecurityRequest(request, env);
      request = prepared.request;
      const url = new URL(request.url);
      try {
        const response = await runWithProviderTelemetry({
          request,
          env,
          ctx,
          dispatch: () => oauthProvider(url.origin).fetch(request, env, ctx),
          wasDelegated: () => delegatedRequests.has(request),
        });
        const publicPage = canCachePublicPage(request, response);
        const secured = applyResponseSecurity(request, response, prepared.policy);
        return publicPage ? await cachePublicPage(request, secured) : secured;
      } catch {
        return applyResponseSecurity(
          request,
          Response.json({ error: "Request failed" }, { status: 500 }),
          prepared.policy,
        );
      } finally {
        delegatedRequests.delete(request);
      }
    },
  };
}
