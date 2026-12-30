import getSortedPosts from "@utils/getSortedPosts";
import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";
import { renderPostPreview } from "../../../og/post";

export const getStaticPaths = (async () => {
  const posts = getSortedPosts(await getCollection("blog"));
  return posts
    .filter(({ data }) => !data.ogImage)
    .map((post) => ({ params: { slug: post.id }, props: { post } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ post: CollectionEntry<"blog"> }> = ({ props }) =>
  renderPostPreview(props.post);
