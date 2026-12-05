<script lang="ts">
  import { appFetch as fetch, appPath } from "@/mount-path.js";
  import { invalidateAll } from "@/src/lib/browser";
  import AccountPrivacy from "./AccountPrivacy.svelte";
  import MoveBin from "./MoveBin.svelte";
  import type { FreebinOrganization } from "./account-types";
  import "./styles/Account.css";
  import WorkspaceAccount from "./WorkspaceAccount.svelte";
  type AccountUser = {
    id: string;
    email: string;
    storageUsedBytes?: number;
    storageLimitBytes?: number;
  };
  type AccountBin = {
    binId: string;
    name: string;
    isOwner: number | boolean;
    ownerEmail: string | null;
    interactionCount: number;
  };
  type AccountKey = {
    id: string;
    name: string;
    prefix: string;
    createdAt: string;
  };
  type AccountData = {
    user?: AccountUser | null;
    bins?: AccountBin[];
    apiKeys?: AccountKey[];
    organizations?: FreebinOrganization[];
    organizationId?: string | null;
    canManage?: boolean;
    binLimit?: number;
    keyLimit?: number;
    storageUsedBytes?: number;
    storageLimitBytes?: number;
    siteOrigin?: string;
    accountManagementUrl?: string;
    returnTo?: string;
    authError?: string;
  };
  function organizationQuery(organizationId: string | null) {
    return organizationId ? `?${new URLSearchParams({ organizationId })}` : "";
  }
  let { data = {} }: { data?: AccountData } = $props();
</script>

{#key `${data.user?.id ?? "guest"}:${data.organizationId ?? "personal"}`}
  <WorkspaceAccount {data}></WorkspaceAccount>
{/key}
