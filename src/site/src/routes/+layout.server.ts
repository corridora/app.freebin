import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ locals }) => ({
  layout: await locals.freebin.loadLayout(),
});
