import type { CollectionEntry } from "astro:content";
import extractLinkCardUrl from "./extractLinkCardUrl";

/** Where a linkpost points: the first link in it, or the post itself. */
export function getLinkpostTarget(post: CollectionEntry<"blog">) {
  const url = extractLinkCardUrl(post.body ?? "");
  if (!url || !URL.canParse(url))
    return { href: `/posts/${post.id}/`, host: null };
  return { href: url, host: getHost(url) };
}

export const getHost = (url: string) =>
  new URL(url).hostname.replace(/^www\./, "");

/** Whether a linkpost says anything beyond the link. */
export function hasCommentary(post: CollectionEntry<"blog">) {
  return (post.body ?? "")
    .replace(/<LinkCard\b[^>]*\/>/g, "")
    .replace(/^import .*$/gm, "")
    .trim().length;
}
