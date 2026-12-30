import { getCollection, type CollectionEntry } from "astro:content";
import getSortedPosts from "./getSortedPosts";

type Post = CollectionEntry<"blog">;
export type FeedName = "all" | CollectionEntry<"blog">["data"]["type"];

interface FilterInfo {
  id: FeedName;
  /** In the row of filters. */
  label: string;
  /** Above the list of posts. */
  title: string;
}

export const FILTERS: FilterInfo[] = [
  { id: "all", label: "all", title: "recent posts" },
  { id: "writing", label: "writings", title: "writings" },
  { id: "weblog", label: "weblogs", title: "weblogs" },
  { id: "devlog", label: "devlogs", title: "devlogs" },
];
export const FEED_PAGE_SIZE = 25;

/** The posts in a feed, and the featured writing that sits above it. */
export async function getFeedPosts(filter: FeedName) {
  const posts = getSortedPosts(await getCollection("blog"));
  const showsFeatured = filter === "all" || filter === "writing";
  const isFeatured = (post: Post) =>
    showsFeatured && !!post.data.featured && post.data.type === "writing";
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
