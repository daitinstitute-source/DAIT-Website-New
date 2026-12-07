// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import icon from "astro-icon";
import tailwindcss from "@tailwindcss/vite";

/**
 * Dev-only bridge for the lead pipeline.
 *
 * `/api/leads` is a serverless function, and `astro dev` serves none, so the forms
 * used to 404 locally and no lead could be tested without deploying. This plugin runs
 * the SAME pipeline the deployed function runs (src/lib/leads.ts) inside the dev
 * server, with credentials read from `.dev.vars`, so submitting a form on
 * localhost:4321 files a real contact + deal in Brevo.
 *
 * Calling the shared module rather than one host's adapter is deliberate: dev then
 * behaves identically whether the site deploys to Vercel or Cloudflare.
 *
 * `apply: "serve"` — dev only, production is untouched.
 */
/** @returns {import("vite").Plugin} */
function devLeadsApi() {
  return {
    name: "dait:dev-leads-api",
    apply: "serve",
    /** @param {import("vite").ViteDevServer} server */
    configureServer(server) {
      server.middlewares.use(
        /**
         * \@param {import("node:http").IncomingMessage} req
         * \@param {import("node:http").ServerResponse} res
         * \@param {(err?: unknown) => void} next
         */
        async (req, res, next) => {
        const path = (req.url || "").split("?")[0];
        if (path !== "/api/leads") return next();
        if (req.method !== "POST") return next();

        try {
          /** @type {Buffer[]} */
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const body = Buffer.concat(chunks).toString("utf8");

          // The real pipeline + the same env vars the host would inject.
          const { handleLead } = await server.ssrLoadModule("/src/lib/leads.ts");
          const { loadEnv } = await server.ssrLoadModule("/scripts/_env.mjs");
          const env = loadEnv();

          if (!env.BREVO_API_KEY) {
            console.warn(
              "\n[leads] BREVO_API_KEY missing in .dev.vars — the lead will be logged, not sent to Brevo.\n",
            );
          }

          let lead;
          try {
            lead = JSON.parse(body);
          } catch {
            res.statusCode = 400;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
            return;
          }

          const { status, body: payload } = await handleLead(lead, env);
          const text = JSON.stringify(payload);
          console.log(`[leads] ${status} ${text}`);
          res.statusCode = status;
          res.setHeader("content-type", "application/json");
          res.end(text);
        } catch (err) {
          console.error("[leads] dev handler error:", err);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ ok: false, error: String(err) }));
        }
      });
    },
  };
}

/**
 * Dev-only bridge for the chatbot, for the same reason as devLeadsApi above:
 * `/api/chat` is a serverless function and `astro dev` serves none.
 *
 * Streams SSE straight through, so local chat behaves like production rather
 * than arriving in one lump — which is where response-buffering bugs hide.
 *
 * Note this spends real API credit on every local message, same as the lead
 * bridge files real Brevo contacts.
 */
/** @returns {import("vite").Plugin} */
function devChatApi() {
  return {
    name: "dait:dev-chat-api",
    apply: "serve",
    /** @param {import("vite").ViteDevServer} server */
    configureServer(server) {
      server.middlewares.use(
        /**
         * \@param {import("node:http").IncomingMessage} req
         * \@param {import("node:http").ServerResponse} res
         * \@param {(err?: unknown) => void} next
         */
        async (req, res, next) => {
          const path = (req.url || "").split("?")[0];
          if (path !== "/api/chat") return next();
          if (req.method !== "POST") return next();

          try {
            /** @type {Buffer[]} */
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);

            const { streamChat, validateChat } = await server.ssrLoadModule("/src/lib/chat.ts");
            const { loadEnv } = await server.ssrLoadModule("/scripts/_env.mjs");
            const env = loadEnv();

            if (!env.ANTHROPIC_API_KEY) {
              console.warn("\n[chat] ANTHROPIC_API_KEY missing in .dev.vars — chat will 503.\n");
            }

            let body;
            try {
              body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            } catch {
              res.statusCode = 400;
              res.setHeader("content-type", "application/json");
              res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
              return;
            }

            const bad = validateChat(body, env, undefined, "dev");
            if (bad) {
              console.log(`[chat] ${bad.status} ${bad.message}`);
              res.statusCode = bad.status;
              res.setHeader("content-type", "application/json");
              res.end(JSON.stringify({ ok: false, error: bad.message }));
              return;
            }

            res.statusCode = 200;
            res.setHeader("content-type", "text/event-stream; charset=utf-8");
            res.setHeader("cache-control", "no-cache, no-transform");

            const reader = (await streamChat(body, env)).getReader();
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) res.write(value);
            }
            res.end();
          } catch (err) {
            console.error("[chat] dev handler error:", err);
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader("content-type", "application/json");
              res.end(JSON.stringify({ ok: false, error: String(err) }));
            } else {
              res.end();
            }
          }
        },
      );
    },
  };
}

/**
 * Dev-only Tailwind CSS fallback.
 *
 * Application Control on this machine blocks Tailwind's native scanner, and the
 * WASM fallback it loads instead cannot read the filesystem under WASI — it
 * returns zero class candidates, so `astro dev` serves every page unstyled with
 * no error anywhere. scripts/dev-tailwind.mjs rebuilds the same stylesheet by
 * feeding file contents to the scanner directly; this serves it.
 *
 * `apply: "serve"` — production builds never touch this. See the header of
 * scripts/dev-tailwind.mjs for the full explanation and how to remove it.
 */
/** @returns {import("vite").Plugin} */
function devTailwindFallback() {
  const ROUTE = "/__dev-tailwind.css";
  /** @type {string | null} */
  let cache = null;
  return {
    name: "dait:dev-tailwind-fallback",
    apply: "serve",
    /** @param {import("vite").ViteDevServer} server */
    configureServer(server) {
      // Any source edit can introduce a class name, so drop the cache and let
      // the next request rebuild. A full rebuild is ~2s, only on first paint.
      server.watcher.on("all", (_event, file) => {
        if (typeof file === "string" && file.includes("src")) cache = null;
      });

      server.middlewares.use(async (req, res, next) => {
        if ((req.url || "").split("?")[0] !== ROUTE) return next();
        try {
          if (cache === null) {
            const { buildDevCss } = await import("./scripts/dev-tailwind.mjs");
            const built = await buildDevCss();
            cache = built.css;
            console.log(
              `[dev-tailwind] ${(built.css.length / 1024).toFixed(0)} KB from ` +
                `${built.files} files, ${built.candidates} classes`,
            );
          }
          res.setHeader("content-type", "text/css; charset=utf-8");
          res.setHeader("cache-control", "no-cache");
          res.end(cache);
        } catch (err) {
          console.error("[dev-tailwind] build failed:", err);
          res.statusCode = 500;
          res.setHeader("content-type", "text/css; charset=utf-8");
          res.end(`/* dev-tailwind failed: ${String(err)} */`);
        }
      });
    },
  };
}

// https://astro.build/config
export default defineConfig({
  // Static output. Per-route SSR opt-in later via `export const prerender = false`
  // (add the Cloudflare adapter in Phase 2 when /api/leads is built).
  output: "static",
  site: process.env.PUBLIC_SITE_URL || "https://www.daitinstitute.com",
  /**
   * Keep every noindex page out of the sitemap. Submitting a URL you also tell
   * Google not to index earns a "Submitted URL marked noindex" error in Search
   * Console — not a ranking penalty, but it buries real problems in noise.
   *
   * Anything added here must match a page that sets `noindex` in its BaseLayout
   * props, and vice versa; the two are a pair.
   *   /brochure/   — shared by WhatsApp link, not a landing page
   *   /thank-you/  — post-submit only (the LIVE robots.txt disallows it too)
   *   /verify/     — certificate lookup, reached with a code
   */
  integrations: [
    react(),
    mdx(),
    sitemap({
      filter: (page) =>
        !["/brochure/", "/thank-you/", "/verify/", "/design/"].some((p) => page.includes(p)),
    }),
    icon(),
  ],
  vite: {
    plugins: [tailwindcss(), devTailwindFallback(), devLeadsApi(), devChatApi()],
  },
});
