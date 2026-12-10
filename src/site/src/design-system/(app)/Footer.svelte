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
      heading: "Freebin",
      links: [
        { label: "API docs", href: appPath("/docs") },
        { label: "Terms and Conditions", href: appPath("/terms") },
      ],
    },
    {
      heading: "Resources",
      links: [{ label: "GitHub", href: "https://github.com/corridora/freebin" }],
    },
    {
      heading: "Company",
      links: [
        { label: "Corridora", href: "https://www.corridora.ai" },
        { label: "Blog", href: "https://www.corridora.ai/blog" },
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
