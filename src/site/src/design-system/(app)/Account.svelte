<script lang="ts">
  import WorkspaceAccount from "./WorkspaceAccount.svelte";
  import type { AccountData } from "./account-types";

  let {
    data = {},
    management = false,
  }: {
    data?: AccountData;
    management?: boolean;
  } = $props();
</script>

{#key `${data.user?.id ?? "guest"}:${data.organizationId ?? "personal"}`}
  <WorkspaceAccount {data} {management} />
{/key}
