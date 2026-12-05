<script lang="ts">
  import Inspector from "@design/(app)/Inspector.svelte";
  let { data } = $props();
</script>

{#key data.pageData.id}
  <Inspector data={data.pageData} />
{/key}
