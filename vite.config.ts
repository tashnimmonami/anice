import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { offlineShell } from "./build/offline.ts";

export default defineConfig({
  plugins: [react(), offlineShell()],
  build: {
    license: { fileName: "bundled-licenses.md" },
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: "yjs", test: /node_modules[/](?:yjs|lib0)[/]/ }],
        },
      },
    },
  },
});
