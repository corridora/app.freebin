<script lang="ts">
  import Consent from "@design/(app)/Consent.svelte";
  let { data } = $props();
</script>

<Consent data={data.pageData} />
