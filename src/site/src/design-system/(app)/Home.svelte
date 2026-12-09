<script lang="ts">
  import { page } from '$app/state';
  import { appPath } from '@/mount-path.js';
  import FreebinProduct from './FreebinProduct.svelte';

  const signedIn = $derived(Boolean(page.data.layout?.headerUser));
</script>

<FreebinProduct landmark primaryLabel={signedIn ? 'View bins' : 'Sign up'}
  primaryHref={appPath(signedIn ? '/account' : '/account?intent=signup')}
  demoHref={appPath('/demo')} docsHref={appPath('/docs')}/>
