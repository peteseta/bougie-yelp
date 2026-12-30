import { getCollection, type CollectionEntry } from "astro:content";
import getPostType from "./getPostType";
import getSortedPosts from "./getSortedPosts";

type Post = CollectionEntry<"blog">;
export type FeedName = "all" | ReturnType<typeof getPostType>;

interface FilterInfo {
  id: FeedName;
  /** In the row of filters. */
  label: string;
  /** Above the list of posts. */
  title: string;
}

export const FILTERS: FilterInfo[] = [
  { id: "all", label: "all", title: "Recent posts" },
  { id: "writing", label: "writings", title: "Writings" },
  { id: "weblog", label: "weblogs", title: "Weblogs" },
  { id: "devlog", label: "devlogs", title: "Devlogs" },
];
export const FEED_PAGE_SIZE = 25;

/** The posts in a feed, and the featured writing that sits above it. */
export async function getFeedPosts(filter: FeedName) {
  const posts = getSortedPosts(await getCollection("blog"));
  const showsFeatured = filter === "all" || filter === "writing";
  const isFeatured = (post: Post) =>
    showsFeatured && !!post.data.featured && getPostType(post) === "writing";
  return {
    featured: posts.filter(isFeatured),
    posts: posts.filter(
      (post) =>
        (filter === "all" || getPostType(post) === filter) && !isFeatured(post),
    ),
  };
}

export const feedRoute = (filter: FeedName) =>
  filter === "all" ? "/blog/" : `/blog/${filter}/`;
