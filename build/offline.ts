import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import branding from "../config/branding.json" with { type: "json" };

const manifest = JSON.stringify(
  {
    id: "/",
    name: branding.displayName,
    short_name: branding.displayName,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#faf8f2",
    theme_color: "#faf8f2",
    icons: [192, 512].map((size) => ({
      src: "icons/anice-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
      purpose: "any maskable",
    })),
  },
  null,
  2,
);

export function offlineShell(): Plugin {
  return {
    name: "anice-offline-shell",
    configureServer(server) {
      server.middlewares.use("/manifest.webmanifest", (_request, response) => {
        response.setHeader("Content-Type", "application/manifest+json");
        response.end(manifest);
      });
    },
    writeBundle({ dir }) {
      if (!dir) throw new Error("The app shell requires a build directory.");
      writeFileSync(resolve(dir, "manifest.webmanifest"), manifest);
      const files = readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name !== "sw.js")
        .map((entry) =>
          resolve(entry.parentPath, entry.name)
            .slice(resolve(dir).length + 1)
            .split("\\")
            .join("/"),
        )
        .sort();
      if (!files.includes("index.html"))
        throw new Error("The app shell requires index.html.");
      const source = readFileSync(new URL("./sw.js", import.meta.url), "utf8");
      const hash = createHash("sha256").update(source);
      const integrity = files.map((file) => {
        const bytes = readFileSync(resolve(dir, file));
        hash.update(file).update(bytes);
        return [
          file,
          "sha256-" + createHash("sha256").update(bytes).digest("base64"),
        ];
      });
      const worker =
        "const shellVersion = " +
        JSON.stringify(hash.digest("hex")) +
        ";\n" +
        "const shellFiles = " +
        JSON.stringify(integrity) +
        ";\n" +
        source;
      writeFileSync(resolve(dir, "sw.js"), worker);
    },
  };
}
