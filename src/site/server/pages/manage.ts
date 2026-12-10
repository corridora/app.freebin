import type { PageServerLoad } from "../context.ts";
import { load as loadAccount } from "./account.ts";
import { redirect } from "../http.ts";

export const load: PageServerLoad = async (event) => {
  const data = await loadAccount(event);
  if (!data.user) redirect(303, "/account");
  return data;
};
