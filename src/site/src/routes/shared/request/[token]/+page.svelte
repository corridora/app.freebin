<script lang="ts">
  import SharedRequest from "@design/(app)/SharedRequest.svelte";
  let { data } = $props();
</script>

<SharedRequest data={data.pageData} />
