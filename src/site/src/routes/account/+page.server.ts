import type { PageServerLoad } from "./$types";
import { loadFreebinPage } from "@/src/lib/server/page-load";

export const load: PageServerLoad = ({ locals, url }) =>
  loadFreebinPage(locals, url);
