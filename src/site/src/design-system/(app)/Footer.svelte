<script lang="ts">
  import { routes, appRoutes } from '../../../routes.js';
  import MarketingFooter from "@corridora/design-system/components/MarketingFooter.svelte";
  import { appPath } from "@/mount-path.js";
  import ProductBrand from "./ProductBrand.svelte";
  import "./styles/Footer.css";
  let {
    appVersion,
    appVersionUrl,
  }: { isHome?: boolean; appVersion?: string; appVersionUrl?: string } = $props();
  const columns = [
    {
      heading: "CBT",
      links: [
        { label: "Home", href: routes.telescopeApp },
        { label: "Pricing", href: routes.telescopePlans },
        { label: "Features", href: routes.telescopeFeatures },
        { label: "Terms and Conditions", href: routes.publicTerms },
        { label: "Docs", href: routes.telescopeDocs },
      ],
    },
    {
      heading: "Freebin",
      links: [
        { label: "Home", href: appPath(appRoutes.home) },
        { label: "Pricing", href: appPath(appRoutes.pricing) },
        { label: "Features", href: appPath(appRoutes.features) },
        { label: "Terms and Conditions", href: routes.publicTerms },
        { label: "Docs", href: appPath(appRoutes.docs) },
      ],
    },
    {
      heading: "Corridora",
      links: [{ label: "Home", href: routes.corporateHome }],
    },
    {
      heading: "Company",
      links: [
        { label: "Blog", href: routes.corporateBlog },
        { label: "Contact us", href: routes.publicContact },
        { label: "Privacy Policy", href: routes.publicPrivacy },
      ],
    },
  ];
</script>

<div data-view="Footer">
  <MarketingFooter
    brandName="Freebin"
    homeHref={appPath(appRoutes.home)}
    taglineLines={["Built for developers."]}
    {columns}
    copyright={`© ${new Date().getFullYear()} freebin.org`}
    bottomTagline="HTTP request inspection by Corridora."
    bottomLink={appVersion && appVersionUrl ? { label: `Version: ${appVersion}`, href: appVersionUrl } : undefined}
  >
    {#snippet brand()}<ProductBrand />{/snippet}
  </MarketingFooter>
</div>
