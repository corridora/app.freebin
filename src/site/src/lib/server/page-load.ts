import { error, redirect } from "@sveltejs/kit";
import { appPath } from "@/mount-path.js";

export async function loadFreebinPage(locals: App.Locals, url: URL) {
  try {
    return { pageData: await locals.freebin.loadPage(url) };
  } catch (cause) {
    if (
      cause &&
      typeof cause === "object" &&
      "status" in cause &&
      typeof cause.status === "number"
    ) {
      if (
        "location" in cause &&
        typeof cause.location === "string" &&
        cause.status >= 300 &&
        cause.status <= 308
      ) {
        redirect(cause.status as 303, appPath(cause.location));
      }
      if (
        cause.status >= 400 &&
        cause.status < 600 &&
        "message" in cause &&
        typeof cause.message === "string"
      ) {
        error(cause.status, cause.message);
      }
    }
    throw cause;
  }
}
