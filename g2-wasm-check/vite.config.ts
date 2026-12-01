import { defineConfig } from 'vite';

export default defineConfig({
  // .ehpk 内では相対パスで読ませる
  base: './',
  server: { host: true, port: 5173 },
});
