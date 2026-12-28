import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig(({ mode }) => {
  const isSingleFile = mode === "singlefile";
  return {
    base: "./",
    plugins: isSingleFile ? [react(), tailwindcss(), viteSingleFile()] : [react(), tailwindcss()],
    optimizeDeps: {
      exclude: ["onnxruntime-web"]
    },
    build: {
      target: "es2022",
      outDir: isSingleFile ? "dist-single" : "dist",
      emptyOutDir: true,
      ...(isSingleFile
        ? {
            assetsInlineLimit: 10_000_000,
            cssCodeSplit: false,
            rollupOptions: {
              external: ["onnxruntime-web"]
            }
          }
        : {})
    }
  };
});
