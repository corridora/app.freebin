<script lang="ts">
  import Pricing from "@design/(app)/Pricing.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<Pricing dataCapMb={data.dataCapMb} requestsPerSecond={data.requestsPerSecond} />
