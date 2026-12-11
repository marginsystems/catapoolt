import { resolve } from "node:path";
import { defineConfig } from "vite";
import packageJson from "./package.json";
import { pico8Plugin } from "./tools/vite-plugin-pico8";

export default defineConfig({
  base: "./",
  define: {
    "import.meta.env.PACKAGE_VERSION": JSON.stringify(packageJson.version),
  },
  resolve: {
    alias: {
      "/entry/index": resolve(__dirname, "src/index.ts"),
    },
  },
  plugins: [pico8Plugin()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsDir: "assets",
    sourcemap: false,
    minify: "esbuild",
  },
});
