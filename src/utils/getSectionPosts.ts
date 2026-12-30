import type { PostSection } from "@data/sections";
import getPosts from "./getPosts";

/** A section's posts, newest first: its own writing, and links to others'. */
export default async function getSectionPosts(section: PostSection) {
  const posts = (await getPosts()).filter(
    ({ data }) => data.section === section,
  );
  return {
    writing: posts.filter(({ data }) => data.type !== "weblog"),
    links: posts.filter(({ data }) => data.type === "weblog"),
  };
}
