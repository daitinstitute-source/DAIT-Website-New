/**
 * Two-tone section headings.
 *
 * Every section heading on the site renders one phrase in the brand accent
 * colour. In components that is plain JSX, but a heading that an author
 * overrides per program has to survive as a single string in MDX frontmatter —
 * so the accent is marked inline with {kw}...{/kw}.
 *
 *   "Is this {kw}digital marketing course{/kw} right for you?"
 *
 * The brochure data already used this convention; this is the shared parser so
 * there is one implementation rather than a copy per component.
 *
 * The text is escaped before the markers are substituted, so author copy with
 * an ampersand or a stray angle bracket cannot inject markup through set:html.
 */

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

export function accentHeading(text: string, cls = "text-orange-500"): string {
  return text
    .replace(/[&<>"]/g, (c) => ESCAPES[c])
    .replace("{kw}", `<span class="${cls}">`)
    .replace("{/kw}", "</span>");
}

/** Strip the markers — for places that need the plain words (meta, aria, JSON-LD). */
export function plainHeading(text: string): string {
  return text.replace("{kw}", "").replace("{/kw}", "");
}
