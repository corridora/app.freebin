<script lang="ts">
  import Admin from "@design/(app)/Admin.svelte";
  let { data } = $props();
</script>

<Admin data={data.pageData} />
