import type { CollectionEntry } from "astro:content";
import getPosts from "./getPosts";

type Post = CollectionEntry<"blog">;
export type FeedName = "all" | CollectionEntry<"blog">["data"]["type"];

interface FilterInfo {
  id: FeedName;
  label: string;
}

export const FILTERS: FilterInfo[] = [
  { id: "all", label: "all" },
  { id: "writing", label: "writings" },
  { id: "weblog", label: "weblogs" },
  { id: "devlog", label: "devlogs" },
];
export const FEED_PAGE_SIZE = 25;

/** The posts in a feed, and the featured writing that sits above every feed. */
export async function getFeedPosts(filter: FeedName) {
  const posts = await getPosts();
  const isFeatured = (post: Post) =>
    !!post.data.featured && post.data.type === "writing";
  return {
    featured: posts.filter(isFeatured),
    posts: posts.filter(
      (post) =>
        (filter === "all" || post.data.type === filter) && !isFeatured(post),
    ),
  };
}

export const feedRoute = (filter: FeedName) =>
  filter === "all" ? "/blog/" : `/blog/${filter}/`;
