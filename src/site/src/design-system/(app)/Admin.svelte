<script lang="ts">
  import "./styles/Admin.css";
  let { data = {}, form }: any = $props();
  const formatBytes = (value: unknown) => {
    const bytes = Number(value) || 0;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  };
</script>

<svelte:head>
  <title>{"Admin | freebin.org"}</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>
<div data-view="Admin">
  <main class="admin">
    <header>
      <div>
        <p class="eyebrow">{"ADMINISTRATION"}</p>
        <h1>{"Service overview."}</h1>
      </div>
      <span>
        {"Signed in as "}
        {data.admin.email}
      </span>
    </header>

    <section aria-labelledby="deployment-title" class="deployment">
      <h2 id="deployment-title">Cloudflare deployment</h2>
      {#if data.deployment?.versionId}
        <dl>
          <div>
            <dt>Worker version</dt>
            <dd>
              {#if data.deployment.dashboardUrl}
                <a
                  href={data.deployment.dashboardUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Open Worker deployments in Cloudflare"
                >
                  <code>{data.deployment.versionId}</code>
                </a>
              {:else}
                <code>{data.deployment.versionId}</code>
              {/if}
            </dd>
          </div>
          {#if data.deployment.tag}
            <div>
              <dt>Version tag</dt>
              <dd>{data.deployment.tag}</dd>
            </div>
          {/if}
          {#if data.deployment.uploadedAt}
            <div>
              <dt>Uploaded</dt>
              <dd>
                <time dateTime={data.deployment.uploadedAt}>
                  {new Date(data.deployment.uploadedAt).toLocaleString()}
                </time>
              </dd>
            </div>
          {/if}
        </dl>
      {:else}
        <p>
          {data.deployment?.environment === "local"
            ? "Not deployed (local development)."
            : "Deployment metadata unavailable."}
        </p>
      {/if}
    </section>

    <section aria-label="Service totals" class="totals">
      <article>
        <span>{"Users"}</span>
        <strong>{Number(data.totals?.userCount) || 0}</strong>
      </article>
      <article>
        <span>{"Bins"}</span>
        <strong>{Number(data.totals?.binCount) || 0}</strong>
      </article>
      <article>
        <span>{"Requests"}</span>
        <strong>{Number(data.totals?.requestCount) || 0}</strong>
      </article>
      <article>
        <span>{"Retained"}</span>
        <strong>{formatBytes(data.totals?.retainedBytes)}</strong>
      </article>
    </section>

    <section aria-labelledby="users-title" class="users">
      <div class="section-head">
        <h2 id="users-title">{"Users"}</h2>
        <span>{"Latest 250 accounts"}</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{"Email"}</th>
              <th>{"Created"}</th>
              <th>{"Bins"}</th>
              <th>{"Requests"}</th>
              <th>{"Retained"}</th>
              <th>{"Limit"}</th>
            </tr>
          </thead>
          <tbody>
            {#each data.users as user, _index0}
              <tr>
                <td>{user.email}</td>
                <td>
                  {new Date(String(user.createdAt)).toLocaleString()}
                </td>
                <td>{Number(user.binCount) || 0}</td>
                <td>{Number(user.requestCount) || 0}</td>
                <td>{formatBytes(user.retainedBytes)}</td>
                <td>{formatBytes(user.storageLimitBytes)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  </main>
</div>
