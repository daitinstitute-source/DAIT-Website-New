/**
 * The Turnstile widget as a React field, shared by EnquiryForm and
 * ConsultingForm. Renders nothing visible in the normal case — Managed mode
 * clears most visitors silently — and a short line of text when it cannot run.
 *
 * The parent owns the token: this component only reports it upward. That keeps
 * the submit handlers in charge of when a token is spent and when it has to be
 * thrown away, which matters because a token is single use (see
 * src/lib/turnstile-widget.ts).
 *
 * `resetSignal` is how a parent asks for a fresh token: bump the number after a
 * failed submit and this re-renders the challenge. A callback ref would be
 * tidier, but it would also let a stale closure in a long form hold a reset
 * function belonging to a widget that has already been replaced.
 */
import { useEffect, useRef, useState } from "react";
import { mountTurnstile, type TurnstileHandle } from "../../lib/turnstile-widget";

interface Props {
  siteKey: string;
  /** Called with a token, or "" whenever the held token stops being valid. */
  onToken(token: string): void;
  /** Increment to discard the current token and fetch another. */
  resetSignal?: number;
  /** Tags the challenge in Cloudflare's analytics, e.g. "enquiry". */
  action?: string;
  className?: string;
}

export default function TurnstileField({
  siteKey,
  onToken,
  resetSignal = 0,
  action,
  className = "",
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<TurnstileHandle | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  // onToken is kept in a ref so the widget is mounted exactly once. Passing it
  // as an effect dependency would tear the challenge down and rebuild it on
  // every parent render, which in a controlled form is every keystroke.
  const report = useRef(onToken);
  report.current = onToken;

  useEffect(() => {
    const el = host.current;
    if (!el || !siteKey) return;

    let live = true;
    void mountTurnstile(el, {
      siteKey,
      action,
      onToken: (t) => report.current(t),
      onUnavailable: () => {
        if (live) setUnavailable(true);
      },
    }).then((h) => {
      if (!live) {
        h?.remove();
        return;
      }
      handle.current = h;
    });

    return () => {
      live = false;
      handle.current?.remove();
      handle.current = null;
    };
  }, [siteKey, action]);

  // Parent asked for a new token.
  useEffect(() => {
    if (resetSignal > 0) handle.current?.reset();
  }, [resetSignal]);

  if (!siteKey) return null;

  return (
    <div className={className}>
      <div ref={host} />
      {unavailable && (
        <p className="mt-2 text-xs leading-relaxed text-ink-500">
          Our spam check could not load — this is usually a browser extension or
          a network block. You can still send this, and if it does not go
          through, message us on WhatsApp.
        </p>
      )}
    </div>
  );
}
