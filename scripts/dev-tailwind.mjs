/**
 * dev-tailwind.mjs — local-preview CSS generator. DEV ONLY.
 *
 * ── Why this exists ───────────────────────────────────────────────────────
 * Windows Application Control (Smart App Control) on this machine blocks
 * unsigned native `.node` binaries. Tailwind v4 ships its scanner as one
 * (`@tailwindcss/oxide-win32-arm64-msvc`), so npm falls back to the WASM build
 * (`oxide-wasm32-wasi`). That fallback *loads*, which is why nothing errors —
 * but WASI gives it no preopened directories, so its filesystem walk sees an
 * empty tree:
 *
 *     new Scanner({ sources: [{ base: cwd, pattern: "**\/*" }] }).scan()  →  []
 *
 * Zero candidates means Tailwind generates zero utilities, so `astro dev`
 * serves every page completely unstyled. There is no error message anywhere —
 * the page just renders as naked HTML, which reads like a broken component
 * rather than a broken toolchain.
 *
 * The scanner's OTHER entry point takes file contents directly:
 *
 *     scanner.scanFiles([{ content, extension }])  →  274 candidates
 *
 * It never touches the filesystem, so it is unaffected. This module therefore
 * walks `src/` with Node's own `fs` (plain JS, not blocked), feeds each file's
 * text to `scanFiles`, and compiles the union through Tailwind's normal
 * compiler. The output is byte-for-byte what Tailwind would have produced.
 *
 * ── Scope ─────────────────────────────────────────────────────────────────
 * Dev only. The Vite plugin that serves this is `apply: "serve"`, and the
 * <link> in BaseLayout is behind `import.meta.env.DEV`, so production builds
 * neither call this nor reference the URL. Vercel builds on Linux with the
 * native binding and is entirely unaffected.
 *
 * Note that `npm run build` is separately blocked on this machine by the same
 * policy, on a different binary (`@bruits/satteri-win32-arm64-msvc`), so the
 * dev server is the only way to preview locally. Build errors still surface
 * first on Vercel.
 *
 * ── Removing it ───────────────────────────────────────────────────────────
 * If Application Control is ever lifted, delete this file, the
 * `devTailwindFallback()` plugin in astro.config.mjs, and the dev-only <link>
 * in BaseLayout.astro. Nothing else refers to it.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname, resolve } from "node:path";

/** Extensions that can contain Tailwind class names. */
const SCANNABLE = new Set([
  ".astro", ".ts", ".tsx", ".js", ".jsx", ".mdx", ".md", ".html", ".svelte", ".vue",
]);

/** Directories never worth walking. */
const SKIP = new Set(["node_modules", ".git", "dist", ".astro"]);

function collect(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) collect(path, out);
    else if (SCANNABLE.has(extname(entry))) out.push(path);
  }
  return out;
}

/**
 * Builds the site's full Tailwind stylesheet.
 *
 * @param {string} [root] project root (defaults to cwd)
 * @returns {Promise<{ css: string, files: number, candidates: number }>}
 */
export async function buildDevCss(root = process.cwd()) {
  // Imported lazily so merely loading astro.config does not pull in the WASM
  // runtime — it costs a second or two to initialise.
  const { Scanner } = await import("@tailwindcss/oxide");
  const { compile } = await import("@tailwindcss/node");

  const files = collect(join(root, "src"));
  const scanner = new Scanner({});
  const candidates = new Set();

  for (const file of files) {
    const content = readFileSync(file, "utf8");
    const extension = extname(file).slice(1);
    for (const candidate of scanner.scanFiles([{ content, extension }])) {
      candidates.add(candidate);
    }
  }

  const entry = join(root, "src", "styles", "global.css");
  const compiler = await compile(readFileSync(entry, "utf8"), {
    base: resolve(join(root, "src", "styles")),
    onDependency: () => {},
  });

  return {
    css: compiler.build([...candidates]),
    files: files.length,
    candidates: candidates.size,
  };
}
