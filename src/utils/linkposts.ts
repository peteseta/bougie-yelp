import type { CollectionEntry } from "astro:content";
import { extractLinkCardUrls } from "./extractLinkCardUrl";
import { getLinkTitle } from "./linkTitle";

/**
 * Where a linkpost points: the link in it, or the post itself if it has several
 * links or none. Several links are listed in `links`, and `host` is then the
 * site they have in common, if there is one.
 */
export function getLinkpostTarget(post: CollectionEntry<"blog">) {
  const links = extractLinkCardUrls(post.body ?? "").map((href) => ({
    href,
    title: getLinkTitle(href),
    host: new URL(href).hostname.replace(/^www\./, ""),
  }));
  const host = links[0]?.host;
  return {
    href: links.length === 1 ? links[0].href : `/posts/${post.id}/`,
    host: links.every((link) => link.host === host) ? host : undefined,
    links: links.length > 1 ? links : [],
  };
}

/** Whether a linkpost says anything beyond the link. */
export function hasCommentary(post: CollectionEntry<"blog">) {
  const text = (post.body ?? "")
    .replace(/<LinkCard\b[^>]*\/>/g, "")
    .replace(/^import .*$/gm, "")
    .trim();
  return text !== "";
}
