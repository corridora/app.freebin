<script lang="ts">
  import { routes } from '../../../routes.js';
  import { page } from "$app/state";
  import { navigate } from "@/src/lib/browser";
  import { untrack } from "svelte";
  import { appFetch as fetch, appPath } from "@/mount-path.js";
  import { invalidateAll } from "@/src/lib/browser";
  import AccountPrivacy from "./AccountPrivacy.svelte";
  import MoveBin from "./MoveBin.svelte";
  import type { AccountBin, AccountData, AccountKey } from "./account-types";
  import "./styles/Account.css";
  function organizationQuery(organizationId: string | null) {
    return organizationId ? `?${new URLSearchParams({ organizationId })}` : "";
  }
  let { data, management = false }: { data: AccountData; management?: boolean } =
    $props();
  let accountPath = $derived(management ? "/manage" : "/account");
  let binSearch = $state("");
  let keySearch = $state("");
  let deleteBinId = $state("");
  let deleteConfirmation = $state("");
  let revokeKeyId = $state("");
  let keyCopied = $state(false);
  let notice = $state("");
  const router = {
    push: (url: string) => navigate(url),
    replace: (url: string) => navigate(url, true),
  };
  let search = $derived(page.url.searchParams);
  let startSignup = $derived(search.get("intent") === "signup");
  let organizationId = $derived(data.organizationId ?? null);
  let workspaceScope = $derived(organizationId ? { organizationId } : {});
  let organizations = $state(data.organizations ?? []);
  function setOrganizations(
    value:
      | typeof organizations
      | ((previous: typeof organizations) => typeof organizations),
  ) {
    organizations = typeof value === "function" ? value(organizations) : value;
  }
  let organization = $derived(
    organizations.find(({ id }) => id === organizationId),
  );
  let destinationOrganizations = $derived(
    organizations.filter(({ role }) => role === "tenant_admin"),
  );
  let canManage = $state(!organizationId || data.canManage === true);
  function setCanManage(
    value: typeof canManage | ((previous: typeof canManage) => typeof canManage),
  ) {
    canManage = typeof value === "function" ? value(canManage) : value;
  }
  let user = $state(data.user ?? null);
  function setUser(
    value: typeof user | ((previous: typeof user) => typeof user),
  ) {
    user = typeof value === "function" ? value(user) : value;
  }
  let bins = $state(data.bins ?? []);
  function setBins(
    value: typeof bins | ((previous: typeof bins) => typeof bins),
  ) {
    bins = typeof value === "function" ? value(bins) : value;
  }
  let error = $state("");
  function setError(
    value: typeof error | ((previous: typeof error) => typeof error),
  ) {
    error = typeof value === "function" ? value(error) : value;
  }
  let busy = $state(false);
  function setBusy(
    value: typeof busy | ((previous: typeof busy) => typeof busy),
  ) {
    busy = typeof value === "function" ? value(busy) : value;
  }
  let moving = $state(false);
  function setMoving(
    value: typeof moving | ((previous: typeof moving) => typeof moving),
  ) {
    moving = typeof value === "function" ? value(moving) : value;
  }
  let moveBinId = $state("");
  function setMoveBinId(
    value: typeof moveBinId | ((previous: typeof moveBinId) => typeof moveBinId),
  ) {
    moveBinId = typeof value === "function" ? value(moveBinId) : value;
  }
  let binName = $state("");
  function setBinName(
    value: typeof binName | ((previous: typeof binName) => typeof binName),
  ) {
    binName = typeof value === "function" ? value(binName) : value;
  }
  let apiKeys = $state(data.apiKeys ?? []);
  function setApiKeys(
    value: typeof apiKeys | ((previous: typeof apiKeys) => typeof apiKeys),
  ) {
    apiKeys = typeof value === "function" ? value(apiKeys) : value;
  }
  let keyName = $state("");
  function setKeyName(
    value: typeof keyName | ((previous: typeof keyName) => typeof keyName),
  ) {
    keyName = typeof value === "function" ? value(keyName) : value;
  }
  let newKeyToken = $state("");
  function setNewKeyToken(
    value:
      typeof newKeyToken | ((previous: typeof newKeyToken) => typeof newKeyToken),
  ) {
    newKeyToken = typeof value === "function" ? value(newKeyToken) : value;
  }
  let copiedBinId = $state("");
  function setCopiedBinId(
    value:
      typeof copiedBinId | ((previous: typeof copiedBinId) => typeof copiedBinId),
  ) {
    copiedBinId = typeof value === "function" ? value(copiedBinId) : value;
  }
  let shareBinId = $state("");
  function setShareBinId(
    value:
      typeof shareBinId | ((previous: typeof shareBinId) => typeof shareBinId),
  ) {
    shareBinId = typeof value === "function" ? value(shareBinId) : value;
  }
  let inviteEmail = $state("");
  function setInviteEmail(
    value:
      typeof inviteEmail | ((previous: typeof inviteEmail) => typeof inviteEmail),
  ) {
    inviteEmail = typeof value === "function" ? value(inviteEmail) : value;
  }
  let collaborators = $state<any[]>([]);
  function setCollaborators(
    value:
      | typeof collaborators
      | ((previous: typeof collaborators) => typeof collaborators),
  ) {
    collaborators = typeof value === "function" ? value(collaborators) : value;
  }
  let invitePermissions = $state<Record<string, boolean>>({
    "requests.view": true,
  });
  function setInvitePermissions(
    value:
      | typeof invitePermissions
      | ((previous: typeof invitePermissions) => typeof invitePermissions),
  ) {
    invitePermissions =
      typeof value === "function" ? value(invitePermissions) : value;
  }
  let siteOrigin = $derived(data.siteOrigin);
  let binLimit = $derived(data.binLimit ?? 5);
  let keyLimit = $derived(data.keyLimit ?? 5);
  let storageUsed = $derived(
    organizationId ? data.storageUsedBytes : user?.storageUsedBytes,
  );
  let storageLimit = $derived(
    organizationId ? data.storageLimitBytes : user?.storageLimitBytes,
  );
  let requestedReturnTo = $derived(
    data.returnTo ||
      (typeof location === "undefined"
        ? ""
        : new URLSearchParams(location.search).get("returnTo") || ""),
  );
  let returnTo = $derived(
    requestedReturnTo === "/account" ||
      requestedReturnTo.startsWith("/oauth/authorize?")
      ? requestedReturnTo
      : "/account",
  );
  let ownBins = $derived(
    organizationId ? bins : bins.filter((bin) => Boolean(Number(bin.isOwner))),
  );
  let sharedBins = $derived(
    organizationId ? [] : bins.filter((bin) => !Boolean(Number(bin.isOwner))),
  );
  let visibleBins = $derived(
    [...ownBins, ...sharedBins].filter((bin) =>
      `${bin.name} ${bin.binId} ${bin.ownerEmail ?? ""}`
        .toLowerCase()
        .includes(binSearch.trim().toLowerCase()),
    ),
  );
  let visibleKeys = $derived(
    apiKeys.filter((key) =>
      `${key.name} ${key.prefix}`
        .toLowerCase()
        .includes(keySearch.trim().toLowerCase()),
    ),
  );
  let canAddBin = $derived(
    canManage && !busy && !moving && ownBins.length < binLimit,
  );
  let canAddKey = $derived(
    canManage && !busy && !moving && apiKeys.length < keyLimit,
  );
  let selectedPermissionCount = $derived(
    Object.values(invitePermissions).filter(Boolean).length,
  );
  let permissionFeatures: Array<[string, string, string[]]> = $derived([
    ["bin", "Bin settings", ["view", "edit"]],
    ["requests", "Requests", ["view", "delete"]],
    ["exports", "Exports", ["view", "edit"]],
    ["replay", "Replay", ["view", "edit", "delete"]],
    ["forwarding", "Forwarding", ["view", "edit", "delete"]],
    ["rules", "Rules", ["view", "edit", "delete"]],
    ["config", "Portable config", ["view", "edit"]],
    ["sharing", "Public sharing", ["view", "edit", "delete"]],
    ["collaborators", "Collaborators", ["view"]],
    ["audit", "Audit history", ["view"]],
  ]);
  function selectPermissionPreset(preset: "viewer" | "editor" | "all" | "clear") {
    setInvitePermissions(
      Object.fromEntries(
        permissionFeatures.flatMap(([feature, , actions]) =>
          (actions as string[])
            .filter(
              (action) =>
                preset === "all" ||
                (preset === "viewer" && action === "view") ||
                (preset === "editor" && (action === "view" || action === "edit")),
            )
            .map((action) => [`${feature}.${action}`, true]),
        ),
      ),
    );
  }
  async function load() {
    const query = organizationQuery(organizationId);
    const response = await fetch(`/api/me${query}`, { cache: "no-store" });
    const payload = (await response.json()) as AccountData & { error?: string };
    if (!response.ok || (payload.organizationId ?? null) !== organizationId) {
      throw new Error(payload.error || "Could not refresh this workspace.");
    }
    setUser(payload.user ?? null);
    setBins(payload.bins ?? []);
    setOrganizations(payload.organizations ?? []);
    setCanManage(!organizationId || payload.canManage === true);
    if (!payload.user || (organizationId && !payload.canManage)) {
      setApiKeys([]);
    } else if (payload.apiKeys) {
      setApiKeys(payload.apiKeys);
    } else {
      const keys = await fetch(`/api/account/token${query}`, {
        cache: "no-store",
      });
      if (keys.ok)
        setApiKeys(((await keys.json()) as { keys: AccountKey[] }).keys);
    }
  }
  async function logout() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      setError("Could not sign out. Please try again.");
      return;
    }
    setUser(null);
    setBins([]);
    setApiKeys([]);
    setNewKeyToken("");
    if (organizationId) router.replace("/account");
    await invalidateAll();
  }
  async function createBin() {
    if (!canAddBin) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/bins", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...workspaceScope,
          name: binName.trim() || "Untitled bin",
          termsAccepted: true,
        }),
      });
      const result = (await response.json()) as {
        error?: string;
        inspectUrl?: string;
      };
      if (!response.ok || !result.inspectUrl)
        throw new Error(result.error || "Could not create a bin");
      await invalidateAll();
      const target = new URL(result.inspectUrl, location.origin);
      router.push(target.pathname + target.search);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create a bin");
    } finally {
      setBusy(false);
    }
  }
  async function createApiKey() {
    if (!canAddKey) return;
    setBusy(true);
    setError("");
    setNewKeyToken("");
    keyCopied = false;
    try {
      const response = await fetch("/api/account/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...workspaceScope,
          name: keyName.trim() || (organizationId ? "Capture key" : "API key"),
        }),
      });
      const result = (await response.json()) as {
        error?: string;
        token?: string;
      };
      if (!response.ok || !result.token)
        throw new Error(result.error || "Could not create API key");
      setNewKeyToken(result.token);
      setKeyName("");
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not create API key",
      );
    } finally {
      setBusy(false);
    }
  }
  async function deleteApiKey(id: string) {
    if (!canManage || busy || moving || revokeKeyId !== id) return;
    setBusy(true);
    setError("");
    setNewKeyToken("");
    try {
      const response = await fetch("/api/account/token", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...workspaceScope, id }),
      });
      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        throw new Error(result.error || "Could not revoke API key");
      }
      await load();
      revokeKeyId = "";
      notice = "Key revoked. Requests using it will no longer be accepted.";
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not revoke API key",
      );
    } finally {
      setBusy(false);
    }
  }
  async function deleteBin(bin: AccountBin) {
    if (
      !canManage ||
      !Boolean(Number(bin.isOwner)) ||
      busy ||
      moving ||
      deleteBinId !== bin.binId ||
      deleteConfirmation !== bin.name
    )
      return;
    setBusy(true);
    setError("");
    notice = "";
    try {
      const response = await fetch(
        `/api/v1/bins/${encodeURIComponent(bin.binId)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        throw new Error(result.error || "Could not delete this bin");
      }
      setBins((previous) => previous.filter(({ binId }) => binId !== bin.binId));
      deleteBinId = "";
      deleteConfirmation = "";
      notice = `Deleted ${bin.name}.`;
      await invalidateAll();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not delete this bin",
      );
    } finally {
      setBusy(false);
    }
  }
  async function copyKey() {
    try {
      await navigator.clipboard.writeText(newKeyToken);
      keyCopied = true;
    } catch {
      setError("Could not copy the key. Select and copy it manually.");
    }
  }
  async function copyBinLink(id: string) {
    try {
      await navigator.clipboard.writeText(
        `${location.origin}${appPath(`/b/${id}`)}`,
      );
      setCopiedBinId(id);
      setTimeout(
        () => setCopiedBinId((previous) => (previous === id ? "" : previous)),
        1400,
      );
    } catch {
      setError("Could not copy the endpoint. Select and copy it manually.");
    }
  }
  async function loadCollaborators(id: string) {
    const r = await fetch(`/api/v1/bins/${id}/collaborators`);
    const d = (await r.json()) as {
      collaborators?: any[];
    };
    setCollaborators(r.ok ? d.collaborators || [] : []);
  }
  async function openSharing(id: string) {
    const nextShareBinId = shareBinId === id ? "" : id;
    setMoveBinId("");
    setShareBinId(nextShareBinId);
    setInviteEmail("");
    if (nextShareBinId) await loadCollaborators(nextShareBinId);
  }
  async function saveInvite() {
    const permissions = Object.fromEntries(
      Object.entries(invitePermissions).filter(([, enabled]) => enabled),
    );
    const r = await fetch(`/api/v1/bins/${shareBinId}/collaborators`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, permissions }),
    });
    const d = (await r.json()) as {
      error?: string;
    };
    if (!r.ok) {
      setError(d.error || "Could not share bin");
      return;
    }
    setInviteEmail("");
    await loadCollaborators(shareBinId);
  }
  async function removeCollaborator(id: string) {
    const r = await fetch(`/api/v1/bins/${shareBinId}/collaborators`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ collaboratorId: id }),
    });
    if (r.ok) await loadCollaborators(shareBinId);
    else setError("Could not remove collaborator");
  }
  $effect(() => {
    void data;
    void organizationId;
    return untrack(() => {
      setUser(data.user ?? null);
      setBins(data.bins || []);
      setApiKeys(data.apiKeys || []);
      setOrganizations(data.organizations ?? []);
      setCanManage(!organizationId || data.canManage === true);
    });
  });
</script>

<svelte:head>
  <title>{management ? "Bins & keys | freebin.org" : "Account | freebin.org"}</title>
</svelte:head>
<div data-view="Account">
  <div aria-label={management ? "Bin and key management" : "Account"} class="account">
    {#if user}
      <main>
        <div class="account-head">
          <div>
            <p>{management ? "WORKSPACE MANAGEMENT" : "ACCOUNT"}</p>
            <h1>{management ? "Bins & keys" : user.email}</h1>
            {#if management}
              <p class="management-description">Manage request endpoints and access keys for {organization?.name ?? "your personal workspace"}.</p>
            {/if}
            {#if typeof storageUsed === "number" && typeof storageLimit === "number"}
              <span class="storage">
                {(storageUsed / 1048576).toFixed(2)}
                {" MB of "}
                {(storageLimit / 1048576).toFixed(0)}
                {" MB retained"}
              </span>
            {/if}
          </div>
          {#if !management}
            <div class="account-actions">
              <a href={appPath(`/manage${organizationQuery(organizationId)}`)} class="account-management">Bins &amp; keys</a>
              <button onclick={logout}>{"Sign out"}</button>
              <a
                href={data.accountManagementUrl ||
                  "https://app.corridora.ai/settings"}
                class="account-management"
              >
                {"Manage Corridora account"}
              </a>
            </div>
          {/if}
        </div>
        <div class="workspace-picker">
          <label>
            Workspace
            <select
              value={organizationId ?? ""}
              disabled={busy || moving}
              onchange={(event) => {
                router.push(
                  `${accountPath}${organizationQuery(event.currentTarget.value || null)}`,
                );
              }}
            >
              <option value="">Personal</option>
              {#each organizations as { id, name }}
                <option value={id}>
                  {name}
                </option>
              {/each}
            </select>
          </label>
          {#if organization && !canManage}
            <p>
              An organization administrator can create bins and capture keys.
            </p>
          {/if}
        </div>
        {#if error}
          <p class="error" role="alert">{error}</p>
        {/if}
        {#if notice}<p role="status">{notice}</p>{/if}
        <div class="account-panels">
          <section class="account-panel" aria-labelledby="bins-heading">
            <div class="panel-header">
              <h2 id="bins-heading">
                Bins{" "}
                <span class="bin-count">
                  {ownBins.length}/{binLimit}
                </span>
              </h2>
              <form
                class="create-resource"
                onsubmit={(event) => {
                  event.preventDefault();
                  createBin();
                }}
              >
                <label class="sr-only" for="new-bin-name"> Bin name </label>
                <input
                  id="new-bin-name"
                  maxLength={60}
                  placeholder="Name your bin"
                  disabled={!canAddBin}
                  value={binName}
                  oninput={(event) => setBinName(event.currentTarget.value)}
                />
                <button type="submit" disabled={!canAddBin}> Add </button>
              </form>
            </div>
            {#if !canManage || ownBins.length >= binLimit}
              <p class="panel-note">
                {!canManage
                  ? "An organization administrator can add bins."
                  : "Bin limit reached."}
              </p>
            {/if}
            {#if management}
              <div class="resource-filter">
                <label for="bin-search">Search bins</label>
                <input id="bin-search" type="search" placeholder="Name, endpoint, or owner" bind:value={binSearch} />
              </div>
            {/if}
            <div class="table-wrap">
              <table class="account-table" aria-label="Bins">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Endpoint</th>
                    <th scope="col" class="request-count"> Requests </th>
                    <th scope="col" class="actions-heading"> Actions </th>
                  </tr>
                </thead>
                <tbody>
                  {#if visibleBins.length}
                    {#each visibleBins as bin (bin.binId)}
                      <tr>
                        <th scope="row">
                          <a href={appPath(`/bin/${bin.binId}`)}>
                            {bin.name}
                          </a>
                          {#if !organizationId && !Boolean(Number(bin.isOwner))}
                            <small class="shared-by">
                              Shared by {bin.ownerEmail}
                            </small>
                          {/if}
                        </th>
                        <td>
                          <code class="bin-endpoint">
                            {siteOrigin}/b/{bin.binId}
                          </code>
                        </td>
                        <td class="request-count">
                          {bin.interactionCount}
                        </td>
                        <td>
                          <div class="bin-buttons">
                            <button onclick={() => copyBinLink(bin.binId)}>
                              {copiedBinId === bin.binId
                                ? "Copied!"
                                : "Copy link"}
                            </button>
                            {#if management && canManage && Boolean(Number(bin.isOwner))}
                              <button
                                class="delete"
                                disabled={busy || moving}
                                aria-expanded={deleteBinId === bin.binId}
                                onclick={() => {
                                  deleteBinId = deleteBinId === bin.binId ? "" : bin.binId;
                                  deleteConfirmation = "";
                                  setShareBinId("");
                                  setMoveBinId("");
                                }}
                              >Delete</button>
                            {/if}
                            {#if !organizationId && Boolean(Number(bin.isOwner))}
                              <button
                                disabled={moving}
                                onclick={() => {
                                  deleteBinId = "";
                                  openSharing(bin.binId);
                                }}
                              >
                                {shareBinId === bin.binId ? "Close" : "Share"}
                              </button>
                              {#if destinationOrganizations.length}
                                <button
                                  type="button"
                                  disabled={moving}
                                  aria-expanded={moveBinId === bin.binId}
                                  onclick={() => {
                                    deleteBinId = "";
                                    setShareBinId("");
                                    setMoveBinId(
                                      moveBinId === bin.binId ? "" : bin.binId,
                                    );
                                  }}
                                >
                                  Move to organization
                                </button>
                              {/if}
                            {/if}
                          </div>
                        </td>
                      </tr>
                      {#if moveBinId === bin.binId || shareBinId === bin.binId || deleteBinId === bin.binId}
                        <tr class="bin-details">
                          <td colspan={4}>
                            {#if deleteBinId === bin.binId}
                              <form
                                class="resource-confirmation"
                                aria-label={`Delete ${bin.name}`}
                                onsubmit={(event) => {
                                  event.preventDefault();
                                  void deleteBin(bin);
                                }}
                              >
                                <strong>Delete {bin.name}?</strong>
                                <p>
                                  This permanently deletes the bin and its captured requests.
                                  Its endpoint will stop accepting traffic.
                                </p>
                                <label for={`delete-${bin.binId}`}>Type the bin name to confirm</label>
                                <input
                                  id={`delete-${bin.binId}`}
                                  autocomplete="off"
                                  bind:value={deleteConfirmation}
                                  disabled={busy}
                                />
                                <div class="confirmation-actions">
                                  <button
                                    type="submit"
                                    class="delete"
                                    disabled={busy || deleteConfirmation !== bin.name}
                                  >Delete bin permanently</button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onclick={() => {
                                      deleteBinId = "";
                                      deleteConfirmation = "";
                                    }}
                                  >Cancel</button>
                                </div>
                              </form>
                            {/if}
                            {#if moveBinId === bin.binId}
                              <MoveBin
                                binId={bin.binId}
                                organizations={destinationOrganizations}
                                onBusyChange={setMoving}
                                onClose={() => setMoveBinId("")}
                                onMoved={async (destination) => {
                                  setMoveBinId("");
                                  await invalidateAll();
                                  router.push(
                                    `${accountPath}${organizationQuery(destination)}`,
                                  );
                                }}
                              ></MoveBin>
                            {/if}
                            {#if shareBinId === bin.binId}
                              <div class="share-panel">
                                <h3>
                                  {"Share with a registered user"}
                                </h3>
                                <label>
                                  {"Email"}
                                  <input
                                    type="email"
                                    placeholder="person@example.com"
                                    value={inviteEmail ?? ""}
                                    oninput={(event) => {
                                      setInviteEmail(event.currentTarget.value);
                                    }}
                                  />
                                </label>
                                <div
                                  aria-label="Permission helpers"
                                  class="permission-presets"
                                >
                                  <span>{"Quick select"}</span>
                                  <button
                                    onclick={() =>
                                      selectPermissionPreset("viewer")}
                                    title="Select every view permission"
                                  >
                                    {"Viewer"}
                                  </button>
                                  <button
                                    onclick={() =>
                                      selectPermissionPreset("editor")}
                                    title="Select view and edit/create permissions"
                                  >
                                    {"Editor"}
                                  </button>
                                  <button
                                    onclick={() =>
                                      selectPermissionPreset("all")}
                                    title="Select every available permission"
                                  >
                                    {"All"}
                                  </button>
                                  <button
                                    onclick={() =>
                                      selectPermissionPreset("clear")}
                                    title="Clear every permission"
                                  >
                                    {"Clear selection"}
                                  </button>
                                </div>
                                <div class="permission-grid">
                                  {#each permissionFeatures as feature, _index1}
                                    <fieldset>
                                      <legend>
                                        {feature[1]}
                                      </legend>
                                      {#each feature[2] as action, _index2}
                                        <label>
                                          <input
                                            type="checkbox"
                                            checked={Boolean(
                                              invitePermissions[
                                                `${feature[0]}.${action}`
                                              ],
                                            )}
                                            onchange={(event) => {
                                              const checked =
                                                event.currentTarget.checked;
                                              setInvitePermissions(
                                                (previous) => ({
                                                  ...previous,
                                                  [`${feature[0]}.${action}`]:
                                                    checked,
                                                }),
                                              );
                                            }}
                                          />{" "}
                                          {action === "edit"
                                            ? "edit / create"
                                            : action}
                                        </label>
                                      {/each}
                                    </fieldset>
                                  {/each}
                                </div>
                                <button
                                  onclick={saveInvite}
                                  disabled={!inviteEmail ||
                                    selectedPermissionCount === 0}
                                >
                                  {"Invite or update"}
                                </button>
                                {#if collaborators.length}
                                  <ul>
                                    {#each collaborators as collaborator, _index0}
                                      <li>
                                        <span>
                                          <strong>
                                            {collaborator.email}
                                          </strong>
                                          <small>
                                            {Object.keys(
                                              collaborator.permissions,
                                            ).join(", ")}
                                          </small>
                                        </span>
                                        <button
                                          onclick={() =>
                                            removeCollaborator(collaborator.id)}
                                          class="delete"
                                        >
                                          {"Remove"}
                                        </button>
                                      </li>
                                    {/each}
                                  </ul>
                                {/if}
                              </div>
                            {/if}
                          </td>
                        </tr>
                      {/if}
                    {/each}
                  {:else}
                    <tr>
                      <td colspan={4} class="empty-state">
                        {bins.length
                          ? "No bins match your search."
                          : organizationId
                          ? "This organization has no bins yet."
                          : "No bins yet. Add a bin to create your first endpoint."}
                      </td>
                    </tr>
                  {/if}
                </tbody>
              </table>
            </div>
          </section>
          <section class="account-panel" aria-labelledby="keys-heading">
            <div class="panel-header">
              <h2 id="keys-heading">
                Keys{" "}
                {#if canManage}
                  <span class="bin-count">
                    {apiKeys.length}/{keyLimit}
                  </span>
                {/if}
              </h2>
              <form
                class="create-resource"
                onsubmit={(event) => {
                  event.preventDefault();
                  createApiKey();
                }}
              >
                <label class="sr-only" for="key-name"> Key name </label>
                <input
                  id="key-name"
                  maxLength={60}
                  placeholder="Name your key"
                  disabled={!canAddKey}
                  value={keyName}
                  oninput={(event) => setKeyName(event.currentTarget.value)}
                />
                <button type="submit" disabled={!canAddKey}> Add </button>
              </form>
            </div>
            <p class="panel-note">
              {!canManage
                ? "An organization administrator can manage capture keys."
                : apiKeys.length >= keyLimit
                  ? "Key limit reached. Keys are shown in full only once."
                  : organizationId
                    ? "Use a workspace capture key to send requests to these bins. Keys are shown in full only once."
                    : "Use an API key to send requests to your bins. Keys are shown in full only once."}
            </p>
            {#if newKeyToken}
              <div role="status" class="new-token">
                <strong>Copy this key now</strong>
                <code>{newKeyToken}</code>
                <div class="confirmation-actions">
                  <button onclick={copyKey}>{keyCopied ? "Copied!" : "Copy"}</button>
                  <button onclick={() => {
                    setNewKeyToken("");
                    keyCopied = false;
                  }}>Dismiss key</button>
                </div>
              </div>
            {/if}
            {#if management && canManage}
              <div class="resource-filter">
                <label for="key-search">Search keys</label>
                <input id="key-search" type="search" placeholder="Name or prefix" bind:value={keySearch} />
              </div>
            {/if}
            <div class="table-wrap">
              <table class="account-table" aria-label="Keys">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Prefix</th>
                    <th scope="col">Created</th>
                    <th scope="col" class="actions-heading"> Actions </th>
                  </tr>
                </thead>
                <tbody>
                  {#if visibleKeys.length}
                    {#each visibleKeys as key (key.id)}
                      <tr>
                        <th scope="row">{key.name}</th>
                        <td>
                          <code>{key.prefix}…</code>
                        </td>
                        <td>
                          {new Date(key.createdAt).toLocaleDateString()}
                        </td>
                        <td class="key-actions">
                          <button
                            onclick={() => {
                              revokeKeyId = revokeKeyId === key.id ? "" : key.id;
                            }}
                            aria-expanded={revokeKeyId === key.id}
                            class="delete"
                            disabled={busy || moving}
                          >
                            Revoke
                          </button>
                        </td>
                      </tr>
                      {#if revokeKeyId === key.id}
                        <tr class="bin-details">
                          <td colspan={4}>
                            <div
                              class="resource-confirmation"
                              role="group"
                              aria-label={`Revoke ${key.name}`}
                            >
                              <strong>Revoke {key.name}?</strong>
                              <p>
                                Requests using this key will stop working immediately.
                                This cannot be undone.
                              </p>
                              <div class="confirmation-actions">
                                <button
                                  class="delete"
                                  disabled={busy || moving}
                                  onclick={() => deleteApiKey(key.id)}
                                >Revoke key</button>
                                <button
                                  disabled={busy}
                                  onclick={() => { revokeKeyId = ""; }}
                                >Cancel</button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      {/if}
                    {/each}
                  {:else}
                    <tr>
                      <td colspan={4} class="empty-state">
                        {apiKeys.length
                          ? "No keys match your search."
                          : canManage
                          ? "No keys yet. Add a key to start capturing requests."
                          : "Capture keys are available to organization administrators."}
                      </td>
                    </tr>
                  {/if}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
      {#if !management}<AccountPrivacy />{/if}
    {:else}
      {" "}
      <main class="auth">
        <p class="eyebrow">{"YOUR CORRIDORA ACCOUNT"}</p>
        <h1>
          {startSignup ? "Create a Corridora account" : "Sign in to Freebin"}
        </h1>
        <p>
          {startSignup
            ? "Create and verify your Corridora account, then return to Freebin to create your first bin."
            : "Use your Corridora account to manage private request bins. Sign in and manage your profile at app.corridora.ai."}
        </p>
        <form method="get" action={appPath("/api/auth/login")}>
          <input type="hidden" name="returnTo" value={returnTo} />
          <label class="terms-check">
            <input type="checkbox" name="termsAccepted" value="true" required />
            {" I agree to the "}
            <a href={routes.publicTerms}>{"Terms and Conditions"}</a>
            {" and acknowledge the "}
            <a href={routes.publicPrivacy}>{"Privacy Policy"}</a>
            {"."}
          </label>
          <p class="note">
            Free usage may contribute anonymous aggregate statistics to product improvement
            and publication; that data is never sold. Paid and preview customer data is
            excluded unless the customer separately opts in.
          </p>
          {#if data.authError || error}
            <p class="error" role="alert">
              {data.authError || error}
            </p>
          {/if}
          <div class="auth-actions">
            <button
              type="submit"
              name={startSignup ? "intent" : undefined}
              value={startSignup ? "signup" : undefined}
            >
              {startSignup ? "Create account" : "Continue with Corridora"}
            </button>
            <button
              class="auth-secondary"
              type="submit"
              name={startSignup ? undefined : "intent"}
              value={startSignup ? undefined : "signup"}
            >
              {startSignup ? "Continue with Corridora" : "Create account"}
            </button>
          </div>
        </form>
      </main>
      {" "}
    {/if}
  </div>
</div>
