<script lang="ts">
  import { navigate } from "@/src/lib/browser";
  import { onMount } from "svelte";
  import MarketingHeader from "@corridora/design-system/components/MarketingHeader.svelte";
  import { page } from "$app/state";
  import { afterNavigate } from "$app/navigation";
  import { internalPath } from "@/mount-path.js";
  import { appFetch as fetch, appPath } from "@/mount-path.js";
  import { invalidateAll } from "@/src/lib/browser";
  import ProductBrand from "./ProductBrand.svelte";
  import ThemeToggle from "./ThemeToggle.svelte";
  import ProfileMenu from "./ProfileMenu.svelte";
  import "./styles/Header.css";
  let {
    user = null,
    bins = [],
    organizations = [],
  }: any = $props();
  const router = {
    push: (url: string) => navigate(url),
    replace: (url: string) => navigate(url, true),
  };
  let binName = $state("");
  let creatingBin = $state(false);
  function setCreatingBin(
    value:
      typeof creatingBin | ((previous: typeof creatingBin) => typeof creatingBin),
  ) {
    creatingBin = typeof value === "function" ? value(creatingBin) : value;
  }
  let binError = $state("");
  function setBinError(
    value: typeof binError | ((previous: typeof binError) => typeof binError),
  ) {
    binError = typeof value === "function" ? value(binError) : value;
  }
  let frame = $state<HTMLDivElement>();
  afterNavigate(() => {
    frame
      ?.querySelectorAll<HTMLDetailsElement>("details[open]")
      .forEach((menu) => {
        menu.open = false;
      });
  });
  let binMenu = $state<HTMLDetailsElement | null>(null);
  let pathname = $derived(internalPath(page.url.pathname));
  let organizationId = $derived(
    pathname === "/account" || pathname === "/manage"
      ? page.url.searchParams.get("organizationId")
      : null,
  );
  let managementPath = $derived(
    `/manage${organizationId ? `?${new URLSearchParams({ organizationId })}` : ""}`,
  );
  let navigation = $derived([
    { label: "Home", href: appPath("/"), current: pathname === "/" },
    ...(user
      ? [{
          label: "Bins & keys",
          href: appPath(managementPath),
          current: pathname === "/manage",
        }]
      : []),
    {
      label: "Demo",
      href: appPath("/demo"),
      current: pathname === "/demo",
    },
    { label: "Pricing", href: appPath("/pricing"), current: pathname === "/pricing" },
    { label: "Docs", href: appPath("/docs"), current: pathname === "/docs" },
    ...(user?.isAdmin
      ? [
          {
            label: "Admin",
            href: appPath("/admin"),
            current: pathname === "/admin",
          },
        ]
      : []),
  ]);
  async function signOut() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) throw new Error("Could not log out");
    await invalidateAll();
    router.replace("/account");
  }
  async function createBin(event: any) {
    event.preventDefault();
    setCreatingBin(true);
    setBinError("");
    const response = await fetch("/api/v1/bins", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: binName.trim() || "Untitled bin",
        termsAccepted: true,
      }),
    });
    const result = (await response.json()) as {
      inspectUrl?: string;
      error?: string;
    };
    if (response.ok && result.inspectUrl) {
      binName = "";
      setCreatingBin(false);
      if (binMenu) binMenu.open = false;
      await invalidateAll();
      const target = new URL(result.inspectUrl, location.origin);
      router.push(target.pathname + target.search);
      return;
    }
    setBinError(result.error || "Could not create bin");
    setCreatingBin(false);
  }
  onMount(() => {
    function dismiss(event: Event) {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        const menus = frame?.querySelectorAll<HTMLDetailsElement>("details[open]");
        menus?.forEach((menu) => {
          menu.querySelector("summary")?.focus();
          menu.open = false;
        });
        return;
      }
      if (binMenu?.open && event.target instanceof Node && !binMenu.contains(event.target)) {
        binMenu.open = false;
      }
    }
    window.addEventListener("click", dismiss);
    window.addEventListener("keydown", dismiss, true);
    return () => {
      window.removeEventListener("click", dismiss);
      window.removeEventListener("keydown", dismiss, true);
    };
  });
</script>

<div data-view="Header" bind:this={frame}>
  <MarketingHeader
    brandName="Freebin"
    homeHref={appPath("/")}
    homeLabel="Freebin home"
    {navigation}
    actions={user ? [] : [
      { label: "Log in", href: appPath("/account") },
      { label: "Create account", href: appPath("/account?intent=signup"), tone: "primary" },
    ]}
    mobileMenuLabel="Open navigation"
    mobileNavigationLabel="Mobile navigation"
  >
    {#snippet brand()}<ProductBrand />{/snippet}
    {#snippet end()}
      {#if user}
        <details bind:this={binMenu} class="bin-menu">
          <summary data-custom-marker>{bins.length ? "Bins" : "Create bin"}</summary>
          <div class="bin-options">
            <a href={appPath(managementPath)}>Manage bins &amp; keys</a>
            {#each bins as bin}
              <a href={appPath(`/bin/${bin.id}`)}>{bin.name}</a>
            {/each}
            {#if bins.length < 5}
              <form onsubmit={createBin} class="create-bin-form">
                <label for="header-bin-name">Create bin</label>
                <input id="header-bin-name" maxlength={60} placeholder="Bin name" bind:value={binName} />
                <button disabled={creatingBin}>{creatingBin ? "Creating…" : "Create bin"}</button>
                {#if binError}<span role="alert" class="bin-error">{binError}</span>{/if}
              </form>
            {/if}
          </div>
        </details>
        <ProfileMenu {user} {organizations} onLogout={signOut} />
      {:else}
        <ThemeToggle />
      {/if}
    {/snippet}
  </MarketingHeader>
</div>
