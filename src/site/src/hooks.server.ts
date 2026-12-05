import { env, waitUntil } from "cloudflare:workers";
import type { Handle } from "@sveltejs/kit/hooks";
import { createFreebinWorker } from "../worker.js";
import type { RuntimeEnv } from "../server/context";
import { pageContext, type PageContext } from "../server/page-context";

export const handle: Handle = async ({ event, resolve }) => {
  const context = (event.request as Request & { [pageContext]?: PageContext })[
    pageContext
  ];
  if (context) {
    event.locals.freebin = context;
    return resolve(event);
  }
  if (!import.meta.env.DEV)
    return new Response("Page unavailable", { status: 503 });

  // Vite development uses the adapter's local binding proxy. The compiled
  // Worker entry runs the same dispatch before the framework receives a request.
  const worker = createFreebinWorker((_request, _env, _ctx, readers) => {
    event.locals.freebin = readers;
    return resolve(event);
  });
  return worker.fetch(
    event.request,
    env as RuntimeEnv,
    { waitUntil } as ExecutionContext,
  );
};
