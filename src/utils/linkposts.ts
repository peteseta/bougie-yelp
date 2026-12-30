import type { CollectionEntry } from "astro:content";
import { extractLinkCardUrls } from "./extractLinkCardUrl";

/**
 * Where a linkpost points: the first link in it, or the post itself. `more` is
 * for any other links.
 */
export function getLinkpostTarget(post: CollectionEntry<"blog">) {
  const [first, ...more] = extractLinkCardUrls(post.body ?? "").map((href) => ({
    href,
    host: new URL(href).hostname.replace(/^www\./, ""),
  }));
  return { ...(first ?? { href: `/posts/${post.id}/`, host: null }), more };
}

/** Whether a linkpost says anything beyond the link. */
export function hasCommentary(post: CollectionEntry<"blog">) {
  const text = (post.body ?? "")
    .replace(/<LinkCard\b[^>]*\/>/g, "")
    .replace(/^import .*$/gm, "")
    .trim();
  return text !== "";
}
