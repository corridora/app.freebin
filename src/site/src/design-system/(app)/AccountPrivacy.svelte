<script lang="ts">
  import { onMount } from "svelte";
  import {
    analyticsConsent,
    openPrivacyPreferences,
    type AnalyticsConsent,
  } from "./analytics-consent";

  let choice = $state<AnalyticsConsent>("pending");
  function setChoice(
    value: typeof choice | ((previous: typeof choice) => typeof choice),
  ) {
    choice = typeof value === "function" ? value(choice) : value;
  }
  let message = $state("");
  function setMessage(
    value: typeof message | ((previous: typeof message) => typeof message),
  ) {
    message = typeof value === "function" ? value(message) : value;
  }
  let error = $state("");
  function setError(
    value: typeof error | ((previous: typeof error) => typeof error),
  ) {
    error = typeof value === "function" ? value(error) : value;
  }
  onMount(() =>
    analyticsConsent().subscribe((next) => {
      setChoice(next);
      setMessage("");
      setError("");
    }),
  );
  function revoke() {
    setMessage("");
    if (!analyticsConsent().save("denied")) {
      setError(
        "Your browser could not save this preference. Analytics remains off.",
      );
      return;
    }
    setError("");
    setMessage("Analytics consent revoked.");
  }
</script>

<section class="account-privacy" aria-labelledby="account-privacy-title">
  <h2 id="account-privacy-title">Privacy preferences</h2>
  <p>
    Analytics is {choice === "granted" ? "allowed" : "off"} in this browser. Manage
    your choice or revoke consent at any time. Essential storage stays on.
  </p>
  <div class="account-privacy-actions">
    <button type="button" onclick={openPrivacyPreferences}>
      Privacy preferences
    </button>
    <button type="button" onclick={revoke} disabled={choice !== "granted"}>
      Revoke analytics consent
    </button>
  </div>
  {#if message}
    <p role="status">{message}</p>
  {/if}
  {#if error}
    <p role="alert">{error}</p>
  {/if}
</section>
