/**
 * Cloudflare Turnstile — the browser half.
 *
 * One loader shared by every form, because the Cloudflare script must be
 * fetched exactly once per page however many widgets sit on it. Three forms use
 * this: EnquiryForm.tsx and ConsultingForm.tsx (via TurnstileField.tsx) and the
 * inline script in BrochureDownload.astro.
 *
 * Explicit rendering, not implicit. Implicit rendering scans the DOM when the
 * script executes, which races with React hydration — an island that mounts
 * after the scan gets no widget and the visitor is silently blocked. Rendering
 * on demand, when the element exists, has no such race.
 *
 * TOKENS ARE SINGLE USE AND EXPIRE. Cloudflare invalidates a token once it has
 * been verified, and after about five minutes regardless. So:
 *   · `refresh-expired: "auto"` lets Cloudflare replace an aged token itself
 *     while the visitor is still filling the form;
 *   · callers MUST call `reset()` after a failed submit, or the retry sends a
 *     token the server has already consumed and fails as "timeout-or-duplicate"
 *     — which would look, from the visitor's side, like the form is broken.
 */

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface RenderOptions {
  sitekey: string;
  callback?: (token: string) => void;
  "error-callback"?: () => void;
  "expired-callback"?: () => void;
  "timeout-callback"?: () => void;
  theme?: "light" | "dark" | "auto";
  size?: "normal" | "flexible" | "compact";
  appearance?: "always" | "execute" | "interaction-only";
  "refresh-expired"?: "auto" | "manual" | "never";
  action?: string;
}

interface TurnstileApi {
  render(el: HTMLElement | string, options: RenderOptions): string | undefined;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loader: Promise<TurnstileApi> | null = null;

/** Fetch the Cloudflare script once per page; later callers share the promise. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (loader) return loader;

  loader = new Promise<TurnstileApi>((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("turnstile: no window"));
      return;
    }
    if (window.turnstile) {
      resolve(window.turnstile);
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${SCRIPT_SRC}"]`,
    );
    const script = existing ?? document.createElement("script");

    const settle = () =>
      window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error("turnstile: script ran but api is missing"));

    script.addEventListener("load", settle);
    script.addEventListener("error", () =>
      // Blocked by an extension, a corporate proxy, or simply offline.
      reject(new Error("turnstile: script failed to load")),
    );

    if (!existing) {
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });

  return loader;
}

export interface TurnstileHandle {
  /** Fetch a fresh token. Call after any failed submit — tokens are single use. */
  reset(): void;
  /** Tear the widget down. Call on unmount. */
  remove(): void;
}

export interface MountOptions {
  siteKey: string;
  /** Fires with a token when the challenge passes, and with "" when it lapses. */
  onToken(token: string): void;
  /**
   * Fires if the widget cannot run at all — script blocked, network down.
   * The caller decides what to do; this module never silently swallows it,
   * because a form that cannot produce a token will be rejected by the server
   * and the visitor has to be told why.
   */
  onUnavailable?(err: Error): void;
  theme?: "light" | "dark" | "auto";
  action?: string;
}

/**
 * Render a widget into `el`. Resolves with a handle, or null if Turnstile could
 * not be loaded (in which case `onUnavailable` has already fired).
 */
export async function mountTurnstile(
  el: HTMLElement,
  opts: MountOptions,
): Promise<TurnstileHandle | null> {
  let api: TurnstileApi;
  try {
    api = await loadTurnstile();
  } catch (err) {
    opts.onUnavailable?.(err as Error);
    return null;
  }

  const id = api.render(el, {
    sitekey: opts.siteKey,
    theme: opts.theme ?? "auto",
    size: "flexible",
    // 'interaction-only' instead of the default 'always': Cloudflare still runs
    // the check and still issues a token for every clean visitor, but shows
    // nothing unless it decides a human has to act. The default would put a
    // ~300x65 box on all four forms, including the slim inline 'Book a visit'
    // row — a visible widget on a lead form costs conversions and buys
    // reassurance nobody asked for.
    appearance: "interaction-only",
    "refresh-expired": "auto",
    action: opts.action,
    callback: (token) => opts.onToken(token),
    // An expired or errored token must clear the one the form is holding,
    // otherwise the form would submit a token it already knows is dead.
    "expired-callback": () => opts.onToken(""),
    "timeout-callback": () => opts.onToken(""),
    "error-callback": () => opts.onToken(""),
  });

  if (!id) {
    opts.onUnavailable?.(new Error("turnstile: render returned no widget id"));
    return null;
  }

  return {
    reset: () => {
      opts.onToken("");
      api.reset(id);
    },
    remove: () => api.remove(id),
  };
}
