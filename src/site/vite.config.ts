import { defineConfig } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { execFileSync } from 'node:child_process';
import { deploymentSettings } from './scripts/cloudflare-config.mjs';

const base = process.env.FREEBIN_BASE_PATH ?? deploymentSettings().FREEBIN_BASE_PATH ?? '';
if (base && base !== '/freebin') throw new Error('FREEBIN_BASE_PATH must be empty or /freebin');
let commit = process.env.FREEBIN_GIT_COMMIT || process.env.GITHUB_SHA || '';
if (!commit) {
  try {
    commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { /* Source exports may not include Git metadata. */ }
}

export default defineConfig({
  define: {
    'process.env.FREEBIN_BASE_PATH': JSON.stringify(base),
    'process.env.FREEBIN_GIT_COMMIT': JSON.stringify(/^[0-9a-f]{40}$/i.test(commit) ? commit : ''),
  },
  plugins: [sveltekit({
    adapter: adapter(),
    alias: { '@': '.', '@design': './src/design-system' },
    paths: { base: base as "" | "/freebin" },
    files: { assets: 'static' },
    // SvelteKit assigns the nonce to its own inline bootstrap scripts.
    csp: { mode: 'nonce', directives: { 'script-src': ['self'] } },
  })],
});
