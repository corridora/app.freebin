import type { RequestEvent } from "./context.ts";
import { layoutLoader, pages } from "./page-table.ts";
import { matchPath } from "./path-matcher.ts";
import { internalPath } from "../mount-path.js";

// A request carries its server-only data readers from the edge entry point
// to SvelteKit. The closures share the validated session and OAuth context.
export const pageContext = Symbol.for("freebin.page-context");

export function createPageContext(event: RequestEvent) {
  return {
    loadLayout: () => layoutLoader(event),
    loadPage: (url: URL): Promise<Record<string, unknown>> => {
      const target = new URL(url);
      target.pathname = internalPath(target.pathname);
      for (const page of pages) {
        const params = matchPath(page.path, target.pathname);
        if (params) return page.loader({ ...event, url: target, params });
      }
      return Promise.resolve({});
    },
  };
}

export type PageContext = ReturnType<typeof createPageContext>;
