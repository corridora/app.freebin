<script lang="ts">
  import { invalidateAll } from "@/src/lib/browser";
  import { onMount } from "svelte";
  import Header from "./Header.svelte";
  import Footer from "./Footer.svelte";
  import Rum from "./Rum.svelte";
  import PrivacyPreferences from "./PrivacyPreferences.svelte";
  import type { Snippet } from "svelte";
  let { layout, children }: { layout: any; children: Snippet } = $props();
  let headerHeight = $state<number>();
  let data = $derived(layout);
  onMount(() => {
    const refresh = () => {
      void invalidateAll();
    };
    window.addEventListener("freebin:session", refresh);
    return () => window.removeEventListener("freebin:session", refresh);
  });
</script>

<div
  class="freebin-shell"
  style:--freebin-header-height={headerHeight ? `${headerHeight}px` : undefined}
>
  <a class="skip-link" href="#page-content">Skip to content</a>
  <div class="shell-header" bind:clientHeight={headerHeight}>
    <Header
      user={data?.headerUser}
      bins={data?.headerBins || []}
      organizations={data?.headerOrganizations || []}
    />
  </div>
  <div id="page-content" tabindex="-1">{@render children()}</div>
  <Footer
    appVersion={data?.appVersion}
    appVersionUrl={data?.appVersionUrl}
  />
</div>
<Rum></Rum>
<PrivacyPreferences></PrivacyPreferences>

<style>
  .skip-link {
    position: fixed;
    top: var(--space-2);
    left: var(--space-2);
    z-index: 3000;
    transform: translateY(-200%);
    padding: var(--space-3);
    background: var(--surface);
    color: var(--ink);
  }
  .skip-link:focus { transform: translateY(0); }
  .shell-header { position: sticky; top: 0; z-index: 10; }
</style>
