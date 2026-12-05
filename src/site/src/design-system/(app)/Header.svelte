<script lang="ts">
  import { navigate } from "@/src/lib/browser";
  import { onMount, untrack } from "svelte";
  import { appFetch as fetch, appPath } from "@/mount-path.js";
  import { invalidateAll } from "@/src/lib/browser";
  import ProductBrand from "./ProductBrand.svelte";
  import ThemeToggle from "./ThemeToggle.svelte";
  import ProfileMenu from "./ProfileMenu.svelte";
  import "./styles/Header.css";
  let {
    data = {},
    user = null,
    bins = [],
    organizations = [],
    isHome = false,
    appVersion,
    body,
    headers = {},
    form,
  }: any = $props();
  const router = {
    push: (url: string) => navigate(url),
    replace: (url: string) => navigate(url, true),
  };
  let binName = $state("");
  function setBinName(
    value: typeof binName | ((previous: typeof binName) => typeof binName),
  ) {
    binName = typeof value === "function" ? value(binName) : value;
  }
  let creatingBin = $state(false);
  function setCreatingBin(
    value:
      | typeof creatingBin
      | ((previous: typeof creatingBin) => typeof creatingBin),
  ) {
    creatingBin = typeof value === "function" ? value(creatingBin) : value;
  }
  let binError = $state("");
  function setBinError(
    value: typeof binError | ((previous: typeof binError) => typeof binError),
  ) {
    binError = typeof value === "function" ? value(binError) : value;
  }
  let mobileOpen = $state(false);
  function setMobileOpen(
    value:
      typeof mobileOpen | ((previous: typeof mobileOpen) => typeof mobileOpen),
  ) {
    mobileOpen = typeof value === "function" ? value(mobileOpen) : value;
  }
  let scrolled = $state(false);
  function setScrolled(
    value: typeof scrolled | ((previous: typeof scrolled) => typeof scrolled),
  ) {
    scrolled = typeof value === "function" ? value(scrolled) : value;
  }
  let navigation = $state<HTMLElement | null>(null);
  let menuButton = $state<HTMLButtonElement | null>(null);
  let binMenu = $state<HTMLDetailsElement | null>(null);
  function closeBinMenu(event: MouseEvent) {
    if (!navigation?.contains(event.target as Node)) {
      setMobileOpen(false);
    }
    if (
      binMenu?.open &&
      event.target instanceof Node &&
      !binMenu.contains(event.target)
    ) {
      binMenu.open = false;
    }
  }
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
      setBinName("");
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
    window.addEventListener("click", closeBinMenu);
    return () => window.removeEventListener("click", closeBinMenu);
  });
  $effect(() => {
    void isHome;
    return untrack(() => {
      if (!isHome) return;
      const onScroll = () => setScrolled(window.scrollY > 4);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => window.removeEventListener("scroll", onScroll);
    });
  });
</script>

<div data-view="Header" data-home={isHome || undefined}>
  <header class="site-header" data-scrolled={scrolled || undefined}>
    <nav
      bind:this={navigation}
      aria-label="Main navigation"
      onkeydown={(event) => {
        if (event.key === "Escape" && mobileOpen) {
          setMobileOpen(false);
          menuButton?.focus();
        }
      }}
    >
      {#if isHome}
        <span class="brand">
          <ProductBrand></ProductBrand>
        </span>
      {:else}
        <a href={appPath("/")} aria-label="Freebin home" class="brand">
          <ProductBrand></ProductBrand>
        </a>
      {/if}
      <div
        class="site-links"
        id="header-navigation"
        data-open={mobileOpen || undefined}
        onclick={(event) => {
          if ((event.target as Element).closest("a")) setMobileOpen(false);
        }}
      >
        {#if !isHome}
          <a href={appPath("/")} class="how"> Home </a>
        {/if}
        <a href={appPath("/demo")}>{"Public demo"}</a>
        <a href={appPath("/docs")}>{"API docs"}</a>
        <a href={appPath("/terms")} class="terms-link">
          {"Terms"}
        </a>
        {#if user}
          {#if user.isAdmin}
            <a href={appPath("/admin")}>{"Admin"}</a>
          {/if}
          <details bind:this={binMenu} class="bin-menu">
            <summary>{bins.length ? "Bins" : "Create bin"}</summary>
            <div class="bin-options">
              {#if bins.length}
                {#each bins as bin, _index0}
                  <a href={appPath(`/bin/${bin.id}`)}>{bin.name}</a>
                {/each}
              {/if}
              {#if bins.length < 5}
                <form onsubmit={createBin} class="create-bin-form">
                  <label for="header-bin-name">
                    {"Create bin"}
                  </label>
                  <input
                    id="header-bin-name"
                    maxLength={60}
                    placeholder="Bin name"
                    value={binName ?? ""}
                    oninput={(event) => {
                      setBinName(event.currentTarget.value);
                    }}
                  />
                  <button disabled={creatingBin}>
                    {creatingBin ? "Creating…" : "Create bin"}
                  </button>
                  {#if binError}
                    <span role="alert" class="bin-error">
                      {binError}
                    </span>
                  {/if}
                </form>
              {/if}
            </div>
          </details>
        {/if}
        {#if user}
          <ProfileMenu {user} {organizations} onLogout={signOut}></ProfileMenu>
        {:else}
          <a href={appPath("/account")} class="account-link"> Account </a>
          {#if !isHome}
            <ThemeToggle></ThemeToggle>
          {/if}
        {/if}
      </div>
      {#if isHome}
        <div class="header-end">
          {#if !user}
            <ThemeToggle></ThemeToggle>
          {/if}
          <button
            bind:this={menuButton}
            class="mobile-navigation-toggle"
            type="button"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            aria-controls="header-navigation"
            onclick={() => setMobileOpen(!mobileOpen)}
          >
            <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden="true">
              <path
                d={mobileOpen
                  ? "M6 6l12 12M6 18L18 6"
                  : "M4 6h16M4 12h16M4 18h16"}
              ></path>
            </svg>
          </button>
        </div>
      {/if}
    </nav>
  </header>
</div>
