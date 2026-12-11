// Public destinations are absolute; app paths are resolved through appPath().
export const CORPORATE_ORIGIN = 'https://corridora.ai';
const FREEBIN_BASE = `${CORPORATE_ORIGIN}/freebin`;

export const routes = Object.freeze({
  corporateHome: `${CORPORATE_ORIGIN}/`,
  corporateBlog: `${CORPORATE_ORIGIN}/blog`,
  publicTerms: `${CORPORATE_ORIGIN}/terms`,
  publicPrivacy: `${CORPORATE_ORIGIN}/privacy`,
  publicContact: `${CORPORATE_ORIGIN}/contact`,
  freebin: FREEBIN_BASE,
  freebinPricing: `${FREEBIN_BASE}/pricing`,
  freebinFeatures: `${FREEBIN_BASE}/#capabilities`,
  freebinDocs: `${FREEBIN_BASE}/docs`,
  freebinDemo: `${FREEBIN_BASE}/demo`,
  telescopeApp: 'https://app.corridora.ai/cbt',
  telescopePlans: `${CORPORATE_ORIGIN}/cbt/plans`,
  telescopeFeatures: `${CORPORATE_ORIGIN}/cbt/features`,
  telescopeDocs: `${CORPORATE_ORIGIN}/cbt/docs`,
});

export const appRoutes = Object.freeze({
  home: '/',
  pricing: '/pricing',
  features: '/#capabilities',
  docs: '/docs',
  terms: '/terms',
});
