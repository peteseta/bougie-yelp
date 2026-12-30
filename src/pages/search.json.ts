import { formatShortDate } from "@utils/formatDate";
import getSortedPosts from "@utils/getSortedPosts";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

export interface SearchEntry {
  id: string;
  title: string;
  description: string;
  tags: string;
  date: string;
}

export const GET: APIRoute = async () => {
  const posts = getSortedPosts(await getCollection("blog"));
  const entries: SearchEntry[] = posts.map(({ id, data }) => ({
    id,
    title: data.title,
    description: data.description,
    tags: data.tags.join(" "),
    date: formatShortDate(data.pubDatetime),
  }));
  return Response.json(entries);
};
