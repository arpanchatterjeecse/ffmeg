import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs keep the site deployable under a GitHub Pages project path.
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0
  }
});
