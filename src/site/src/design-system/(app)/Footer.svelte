<script lang="ts">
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
        { label: "Home", href: "https://app.corridora.ai/cbt" },
        { label: "Pricing", href: "https://corridora.ai/cbt/plans" },
        { label: "Features", href: "https://corridora.ai/cbt/features" },
        { label: "Terms and Conditions", href: "https://corridora.ai/terms" },
        { label: "Docs", href: "https://corridora.ai/cbt/docs" },
      ],
    },
    {
      heading: "Freebin",
      links: [
        { label: "Home", href: appPath("/") },
        { label: "Pricing", href: appPath("/pricing") },
        { label: "Features", href: appPath("/#capabilities") },
        { label: "Terms and Conditions", href: "https://corridora.ai/terms" },
        { label: "Docs", href: appPath("/docs") },
      ],
    },
    {
      heading: "Corridora",
      links: [{ label: "Home", href: "https://corridora.ai/" }],
    },
    {
      heading: "Company",
      links: [
        { label: "Blog", href: "https://corridora.ai/blog" },
        { label: "Contact us", href: "https://corridora.ai/contact" },
      ],
    },
  ];
</script>

<div data-view="Footer">
  <MarketingFooter
    brandName="Freebin"
    homeHref={appPath("/")}
    taglineLines={["Built for developers."]}
    {columns}
    copyright={`© ${new Date().getFullYear()} freebin.org`}
    bottomTagline="HTTP request inspection by Corridora."
    bottomLink={appVersion && appVersionUrl ? { label: `Version: ${appVersion}`, href: appVersionUrl } : undefined}
  >
    {#snippet brand()}<ProductBrand />{/snippet}
  </MarketingFooter>
</div>
