import { getCollection } from "astro:content";
import getPostType from "./getPostType";

/** The newest writing marked as featured. It shows under "blog" in the menu. */
export default async function getFeaturedPost() {
  const posts = await getCollection(
    "blog",
    (post) =>
      !post.data.draft && post.data.featured && getPostType(post) === "writing",
  );
  return posts.sort(
    (a, b) => b.data.pubDatetime.getTime() - a.data.pubDatetime.getTime(),
  )[0];
}
