import { env } from "cloudflare:workers";
import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = () => {
  const target = env.FREEBIN_DOCS_URL;
  if (!target) return {};
  const url = new URL(target);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !url.pathname.replace(/\/$/, "").endsWith("/docs/freebin")
  ) {
    throw new Error(
      "FREEBIN_DOCS_URL must point to the hosted Freebin documentation section",
    );
  }
  redirect(302, url.href);
};
