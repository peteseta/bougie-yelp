import { getCollection } from "astro:content";
import type { PostSection } from "@data/sections";

/** A section's posts, newest first: its own writing, and links to others'. */
export default async function getSectionPosts(section: PostSection) {
  const posts = await getCollection(
    "blog",
    ({ data }) => !data.draft && data.section === section,
  );
  posts.sort(
    (a, b) => b.data.pubDatetime.getTime() - a.data.pubDatetime.getTime(),
  );
  return {
    writing: posts.filter((post) => post.data.type !== "weblog"),
    links: posts.filter((post) => post.data.type === "weblog"),
  };
}
