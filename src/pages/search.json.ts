import { formatLongDate } from "@utils/formatDate";
import getPosts from "@utils/getPosts";
import type { APIRoute } from "astro";

export interface SearchEntry {
  id: string;
  title: string;
  description: string;
  date: string;
}

export const GET: APIRoute = async () => {
  const posts = await getPosts();
  const entries: SearchEntry[] = posts.map(({ id, data }) => ({
    id,
    title: data.title,
    description: data.description.replace(/^via /, ""),
    date: formatLongDate(data.pubDatetime),
  }));
  return Response.json(entries);
};
