import { routes } from '../../../routes.js';

// Keep bookmarked Freebin URLs working after moving the shared policy.
export const GET = () => Response.redirect(routes.publicTerms, 308);
export const HEAD = GET;
