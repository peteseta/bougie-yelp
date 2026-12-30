import type { CollectionEntry } from "astro:content";
import { formatMonth } from "./formatDate";

type Post = CollectionEntry<"blog">;

/** Groups posts that are already in order, so each month appears once. */
export default function getPostsByMonth(posts: Post[]) {
  const months = new Map<string, Post[]>();
  for (const post of posts) {
    const month = formatMonth(post.data.pubDatetime);
    months.set(month, [...(months.get(month) ?? []), post]);
  }
  return [...months].map(([month, posts]) => ({ month, posts }));
}
