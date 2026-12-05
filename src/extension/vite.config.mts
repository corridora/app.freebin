import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [svelte()],
  build: {
    outDir: 'out/webview',
    emptyOutDir: true,
    target: 'chrome124',
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: {
      input: fileURLToPath(new URL('./src/design-system/(app)/inspector/main.ts', import.meta.url)),
      output: {
        format: 'iife',
        entryFileNames: 'inspector.js',
        assetFileNames: (asset) => asset.names.some((name) => name.endsWith('.css'))
          ? 'inspector.css'
          : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
