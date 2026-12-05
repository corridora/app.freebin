import { goto, invalidateAll } from "$app/navigation";
import { appFetch, appPath } from "@/mount-path.js";

export { invalidateAll };

export function navigate(path: string, replaceState = false) {
  return goto(appPath(path), { replaceState });
}

export async function fetchJSON(url: string) {
  const response = await appFetch(url, {
    credentials: "same-origin",
    cache: "no-store",
  });
  const payload = (await response.json()) as Record<string, unknown>;
  if (!response.ok)
    throw new Error(
      typeof payload.error === "string"
        ? payload.error
        : "Unable to load this page",
    );
  return payload;
}
