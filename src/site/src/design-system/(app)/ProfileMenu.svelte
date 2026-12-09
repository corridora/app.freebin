<script lang="ts">
  import { internalPath } from "@/mount-path.js";
  import { page } from "$app/state";
  import { navigate } from "@/src/lib/browser";
  import { onMount } from "svelte";
  import Tooltip from "./Tooltip.svelte";
  import "./styles/ProfileMenu.css";
  type Organization = { id: string; name: string };
  type Props = {
    user: {
      name?: string;
      email?: string;
      avatarUrl?: string;
      profileHref?: string;
    };
    organizations: Organization[];
    onLogout: () => Promise<void>;
  };
  const truncate = (value: string) => {
    const characters = Array.from(value);
    return characters.length > 30
      ? characters.slice(0, 30).join("") + "…"
      : value;
  };
  let { user, organizations, onLogout }: Props = $props();
  const router = {
    push: (url: string) => navigate(url),
    replace: (url: string) => navigate(url, true),
  };
  let pathname = $derived(internalPath(page.url.pathname));
  let search = $derived(page.url.searchParams);
  let organizationId = $derived(
    pathname === "/account" ? (search.get("organizationId") ?? "") : "",
  );
  let organization = $derived(
    organizations.find(({ id }) => id === organizationId),
  );
  let organizationName = $derived(organization?.name ?? "Personal workspace");
  let name = $derived(user.name?.trim() || user.email?.trim() || "Profile");
  let details = $derived(
    [name, user.email, organizationName].filter(Boolean).join("\n"),
  );
  let menu = $state<HTMLDetailsElement | null>(null);
  let summary = $state<HTMLElement | null>(null);
  let theme = $state("classic");
  function setTheme(
    value: typeof theme | ((previous: typeof theme) => typeof theme),
  ) {
    theme = typeof value === "function" ? value(theme) : value;
  }
  let failedAvatar = $state("");
  function setFailedAvatar(
    value:
      | typeof failedAvatar
      | ((previous: typeof failedAvatar) => typeof failedAvatar),
  ) {
    failedAvatar = typeof value === "function" ? value(failedAvatar) : value;
  }
  let pending = $state(false);
  function setPending(
    value: typeof pending | ((previous: typeof pending) => typeof pending),
  ) {
    pending = typeof value === "function" ? value(pending) : value;
  }
  let error = $state("");
  function setError(
    value: typeof error | ((previous: typeof error) => typeof error),
  ) {
    error = typeof value === "function" ? value(error) : value;
  }
  let menuOpen = $state(false);
  function setMenuOpen(
    value: typeof menuOpen | ((previous: typeof menuOpen) => typeof menuOpen),
  ) {
    menuOpen = typeof value === "function" ? value(menuOpen) : value;
  }
  onMount(() => {
    setTheme(
      document.documentElement.dataset.theme === "dark" ? "dark" : "classic",
    );
    function sync(event: StorageEvent) {
      if (event.key !== "corridora.theme.v13" && event.key !== "freebin.theme" && event.key !== null) return;
      const next = event.newValue === "dark" ? "dark" : "classic";
      document.documentElement.dataset.theme = next;
      setTheme(next);
    }
    function outside(event: PointerEvent) {
      if (menu && event.target instanceof Node && !menu.contains(event.target))
        menu.open = false;
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !menu?.open) return;
      event.preventDefault();
      menu.open = false;
      summary?.focus();
    }
    window.addEventListener("storage", sync);
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  });
</script>

<details
  class="profile-menu"
  bind:this={menu}
  ontoggle={(event) => setMenuOpen(event.currentTarget.open)}
>
  <Tooltip content={details} disabled={menuOpen}>
    {#snippet children(tooltipProps)}
      <summary
        data-custom-marker
        bind:this={summary}
        aria-label={`Account: ${details}`}
        {...tooltipProps}
      >
        {#if user.avatarUrl && failedAvatar !== user.avatarUrl}
          <img
            src={user.avatarUrl}
            alt=""
            width={32}
            height={32}
            referrerpolicy="no-referrer"
            onerror={() => setFailedAvatar(user.avatarUrl!)}
          />
        {:else}
          <span class="profile-avatar" aria-hidden="true">
            {Array.from(name)[0].toUpperCase()}
          </span>
        {/if}
        <b>{truncate(name)}</b>
        <span class="profile-organization">
          {truncate(organizationName)}
        </span>
        <span aria-hidden="true">▾</span>
      </summary>
    {/snippet}
  </Tooltip>
  <div class="profile-panel" role="group" aria-label="Account">
    <a href={user.profileHref ?? "https://app.corridora.ai/freebin/profile"}>
      Profile
    </a>
    <label>
      <span>Organization</span>
      <select
        aria-label="Organization"
        value={organization?.id ?? ""}
        onchange={(event) => {
          const id = event.currentTarget.value;
          if (menu) menu.open = false;
          router.push(
            id
              ? `/account?${new URLSearchParams({ organizationId: id })}`
              : "/account",
          );
        }}
      >
        <option value="">Personal workspace</option>
        {#each organizations as { id, name }}
          <option value={id}>
            {name}
          </option>
        {/each}
      </select>
    </label>
    <label>
      Theme
      <select
        aria-label="Theme"
        value={theme}
        onchange={(event) => {
          const next = event.currentTarget.value;
          document.documentElement.dataset.theme = next;
          setTheme(next);
          try {
            localStorage.setItem("corridora.theme.v13", next);
            localStorage.setItem("freebin.theme", next);
          } catch {
            /* The current theme still works without storage. */
          }
        }}
      >
        <option value="classic">Classic</option>
        <option value="dark">Dark</option>
      </select>
    </label>
    <button
      type="button"
      disabled={pending}
      onclick={async () => {
        setPending(true);
        setError("");
        try {
          await onLogout();
        } catch {
          setError("Could not log out. Please try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      {pending ? "Logging out…" : "Log out"}
    </button>
    {#if error}
      <p role="alert">{error}</p>
    {/if}
  </div>
</details>
