<script lang="ts">
  import { routes } from '../../../routes.js';
  import { onMount, untrack } from "svelte";
  import {
    analyticsConsent,
    OPEN_PREFERENCES_EVENT,
    type AnalyticsConsent,
  } from "./analytics-consent";
  import "./styles/PrivacyPreferences.css";

  let choice = $state<AnalyticsConsent>("pending");
  function setChoice(
    value: typeof choice | ((previous: typeof choice) => typeof choice),
  ) {
    choice = typeof value === "function" ? value(choice) : value;
  }
  let open = $state(false);
  function setOpen(
    value: typeof open | ((previous: typeof open) => typeof open),
  ) {
    open = typeof value === "function" ? value(open) : value;
  }
  let error = $state("");
  function setError(
    value: typeof error | ((previous: typeof error) => typeof error),
  ) {
    error = typeof value === "function" ? value(error) : value;
  }
  let rejectButton = $state<HTMLButtonElement | null>(null);
  let returnFocus = $state<HTMLElement | null>(null);
  onMount(() => {
    const unsubscribe = analyticsConsent().subscribe((next) => {
      setChoice(next);
      setOpen(next === "pending");
    });
    const show = () => {
      returnFocus = document.activeElement as HTMLElement;
      setError("");
      setOpen(true);
    };
    window.addEventListener(OPEN_PREFERENCES_EVENT, show);
    return () => {
      unsubscribe();
      window.removeEventListener(OPEN_PREFERENCES_EVENT, show);
    };
  });
  $effect(() => {
    void open;
    return untrack(() => {
      if (open) rejectButton?.focus({ preventScroll: true });
    });
  });
  function save(analytics: "granted" | "denied") {
    if (!analyticsConsent().save(analytics)) {
      setError(
        "Your browser could not save this preference. Analytics remains off.",
      );
      return;
    }
    setError("");
    setOpen(false);
    returnFocus?.focus({ preventScroll: true });
  }
</script>

{#if !open}{:else}
  <section
    class="privacy-preferences"
    role="region"
    aria-labelledby="privacy-preferences-title"
    data-testid="privacy-preferences"
  >
    <div>
      <h2 id="privacy-preferences-title">Privacy preferences</h2>
      <p>
        Essential storage keeps sign-in, security and your preferences working.
        Optional analytics sends page performance and error information to
        Corridora, using a session identifier and an optional experiment cookie.
        Analytics is off until you allow it. On corridora.ai, your choice is
        shared across Corridora subdomains.
      </p>
      <p class="privacy-preferences-status">
        Analytics: {choice === "granted" ? "allowed" : "off"}. Change your
        choice anytime using Privacy preferences on your Account page. Choices
        expire after 180 days.
      </p>
      <p><a href={routes.publicPrivacy}>Privacy Policy</a>. Allowing website analytics does not opt paid or preview customer data into optional reuse.</p>
      {#if error}
        <p role="alert">{error}</p>
      {/if}
    </div>
    <div class="privacy-preferences-actions">
      <button
        type="button"
        bind:this={rejectButton}
        onclick={() => save("denied")}
      >
        Essential only
      </button>
      <button type="button" onclick={() => save("granted")}>
        Allow analytics
      </button>
      {#if choice !== "pending"}
        <button
          type="button"
          onclick={() => {
            setOpen(false);
            returnFocus?.focus({ preventScroll: true });
          }}
        >
          Close
        </button>
      {/if}
    </div>
  </section>
{/if}
