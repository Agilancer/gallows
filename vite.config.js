import { defineConfig } from 'vite';
// There is no build step: GitHub Pages serves this repo as it is. Vite is only the local server.
export default defineConfig({ publicDir: false, server: { port: 5188 } });
