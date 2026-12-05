<script lang="ts">
  import { appFetch as fetch, appPath } from "@/mount-path.js";
  import type { FreebinOrganization } from "./account-types";
  type MoveReview = {
    binId: string;
    organizationId: string;
    version: string;
    collaboratorCount: number;
    captureCount: number;
    replayCount: number;
    ruleCount: number;
    forwardingEnabled: boolean;
    publicSharingEnabled: boolean;
  };
  let {
    binId,
    organizations,
    onClose,
    onMoved,
    onBusyChange,
  }: {
    binId: string;
    organizations: FreebinOrganization[];
    onClose: () => void;
    onMoved: (organizationId: string) => Promise<void>;
    onBusyChange: (busy: boolean) => void;
  } = $props();
  const heading = $props.id();
  let organizationId = $state("");
  function setOrganizationId(
    value:
      | typeof organizationId
      | ((previous: typeof organizationId) => typeof organizationId),
  ) {
    organizationId =
      typeof value === "function" ? value(organizationId) : value;
  }
  let review = $state<MoveReview | null>(null);
  function setReview(
    value: typeof review | ((previous: typeof review) => typeof review),
  ) {
    review = typeof value === "function" ? value(review) : value;
  }
  let confirmed = $state(false);
  function setConfirmed(
    value:
      typeof confirmed | ((previous: typeof confirmed) => typeof confirmed),
  ) {
    confirmed = typeof value === "function" ? value(confirmed) : value;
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
  let organization = $derived(
    organizations.find(({ id }) => id === organizationId),
  );
  async function submit() {
    if (!organization || pending || (review && !confirmed)) return;
    setError("");
    setPending(true);
    onBusyChange(true);
    const path = `/api/v1/bins/${encodeURIComponent(binId)}/move`;
    try {
      const response = review
        ? await fetch(path, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ organizationId, version: review.version }),
          })
        : await fetch(`${path}?${new URLSearchParams({ organizationId })}`, {
            cache: "no-store",
          });
      const body = (await response.json()) as {
        error?: string;
        review?: MoveReview;
      };
      if (!response.ok) {
        if (response.status === 409) {
          setReview(null);
          setConfirmed(false);
        }
        throw new Error(body.error || "Could not prepare or move the bin.");
      }
      if (review) {
        await onMoved(organizationId);
      } else if (
        body.review?.binId === binId &&
        body.review.organizationId === organizationId
      ) {
        setReview(body.review);
      } else {
        throw new Error("The move review could not be loaded. Try again.");
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not move the bin.",
      );
    } finally {
      setPending(false);
      onBusyChange(false);
    }
  }
</script>

<form
  class="share-panel move-panel"
  aria-labelledby={heading}
  onsubmit={(event) => {
    event.preventDefault();
    void submit();
  }}
>
  <h3 id={heading}>Move bin to an organization</h3>
  <label>
    Destination organization
    <select
      value={organizationId}
      disabled={pending}
      required
      onchange={(event) => {
        setOrganizationId(event.currentTarget.value);
        setReview(null);
        setConfirmed(false);
        setError("");
      }}
    >
      <option value="">Select an organization</option>
      {#each organizations as { id, name }}
        <option value={id}>
          {name}
        </option>
      {/each}
    </select>
  </label>
  {#if review}
    <dl>
      <dt>Captured requests</dt>
      <dd>{review.captureCount} move with the bin</dd>
      <dt>Replay history</dt>
      <dd>{review.replayCount} move with the bin</dd>
      <dt>Response rules</dt>
      <dd>{review.ruleCount} move with the bin</dd>
      <dt>Collaborators</dt>
      <dd>{review.collaboratorCount} grants removed</dd>
      <dt>Public sharing</dt>
      <dd>
        {review.publicSharingEnabled
          ? "Existing links revoked"
          : "No active links"}
      </dd>
      <dt>Automatic forwarding</dt>
      <dd>
        {review.forwardingEnabled
          ? "Disabled and settings cleared"
          : "Saved settings cleared"}
      </dd>
    </dl>
    <p>
      The capture URL stays the same. Organization members gain access to the
      bin and its history. Use an organization capture key for new requests.
    </p>
    <label class="move-confirmation">
      <input
        type="checkbox"
        checked={confirmed}
        disabled={pending}
        onchange={(event) => setConfirmed(event.currentTarget.checked)}
        required
      />
      I confirm the move to {organization?.name} and the access changes above.
    </label>
  {/if}
  {#if error}
    <p role="alert" class="error">
      {error}
    </p>
  {/if}
  <div class="move-actions">
    <button
      type="submit"
      disabled={!organization || pending || (!!review && !confirmed)}
    >
      {pending
        ? review
          ? "Moving…"
          : "Checking…"
        : review
          ? "Move bin"
          : "Review move"}
    </button>
    <button type="button" disabled={pending} onclick={onClose}> Cancel </button>
  </div>
</form>
