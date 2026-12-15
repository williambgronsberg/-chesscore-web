import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  // Prod is served from https://<user>.github.io/-chesscore-web/ and dev from /-chesscore-web-dev/.
  // The workflows set BASE_PATH; `npm run dev` serves from the root.
  base: process.env.BASE_PATH || "/",
  build: {
    outDir: "dist",
  },
});
