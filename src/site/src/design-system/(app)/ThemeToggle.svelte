<script lang="ts">
  import { onMount } from "svelte";

  let dark = $state(false);
  function setDark(
    value: typeof dark | ((previous: typeof dark) => typeof dark),
  ) {
    dark = typeof value === "function" ? value(dark) : value;
  }
  onMount(() => {
    setDark(document.documentElement.dataset.theme === "dark");
    function sync(event: StorageEvent) {
      if (event.key !== "corridora.theme.v13" && event.key !== "freebin.theme" && event.key !== null) return;
      const next = event.newValue === "dark";
      document.documentElement.dataset.theme = next ? "dark" : "classic";
      setDark(next);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  });
  function toggle() {
    const next = document.documentElement.dataset.theme !== "dark";
    document.documentElement.dataset.theme = next ? "dark" : "classic";
    setDark(next);
    try {
      localStorage.setItem("corridora.theme.v13", next ? "dark" : "classic");
      localStorage.setItem("freebin.theme", next ? "dark" : "classic");
    } catch {
      // The current palette still works when storage is unavailable.
    }
  }
</script>

<button
  type="button"
  class="theme-toggle"
  onclick={toggle}
  aria-label="Dark theme"
  aria-pressed={dark}
  title={dark ? "Switch to Classic theme" : "Switch to Dark theme"}
>
  <svg class="theme-moon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"></path>
  </svg>
  <svg class="theme-sun" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="4"></circle>
    <path
      d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"
    ></path>
  </svg>
</button>
