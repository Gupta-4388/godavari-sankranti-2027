import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const host =
    env.VITE_SITE_URL ||
    env.CF_PAGES_URL ||
    (env.VERCEL_PROJECT_PRODUCTION_URL &&
      "https://" + env.VERCEL_PROJECT_PRODUCTION_URL);
  const origin = host ? new URL(host).origin : "";
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "guide-pwa",
        transformIndexHtml(html) {
          return html.replaceAll("__ORIGIN__", origin);
        },
        writeBundle({ dir }) {
          const files = readdirSync(dir, {
            recursive: true,
            withFileTypes: true,
          })
            .filter(
              (f) => f.isFile() && !["sw.js", "social.jpg"].includes(f.name),
            )
            .map((f) =>
              (f.parentPath + "/" + f.name)
                .replaceAll("\\", "/")
                .slice(dir.length),
            )
            .sort();
          const code = readFileSync("src/worker.js", "utf8");
          const hash = createHash("sha256").update(code);
          for (const file of files)
            hash.update(file).update(readFileSync(dir + file));
          writeFileSync(
            dir + "/sw.js",
            code
              .replace("__VERSION__", hash.digest("hex").slice(0, 16))
              .replace("__FILES__", JSON.stringify(files)),
          );
        },
      },
    ],
  };
});
