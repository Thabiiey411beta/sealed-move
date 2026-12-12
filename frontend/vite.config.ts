import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Cross-origin isolation headers: the Zama relayer SDK runs WASM in the
// browser and may use worker threads / SharedArrayBuffer. Keep these on
// dev + preview, and replicate them on whatever host serves the build.
const isolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  plugins: [react()],
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  optimizeDeps: {
    // The relayer SDK ships WASM; let Vite serve it as-is instead of
    // pre-bundling it, which commonly breaks WASM/worker loading.
    exclude: ["@zama-fhe/relayer-sdk"],
  },
});
