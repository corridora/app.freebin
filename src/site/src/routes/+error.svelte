<script lang="ts">
  import { page } from "$app/state";
  import { appPath } from "@/mount-path.js";
</script>

<main class="shell page-message" role="alert">
  <h1>{page.status === 404 ? "Page not found" : "Page unavailable"}</h1>
  <p>{page.error?.message}</p>
  <a href={appPath("/account")}>Go to account</a>
</main>
