import type { Site } from "./types";

export const SITE: Site = {
  website: "https://notbeli.blog/",
  author: "Author",
  profile: "https://github.com/peteseta/",
  desc: "My little corner of the internet",
  title: "BougieYelp",
  postPerPage: 10,
};

export const LOCALE = {
  lang: "en",
  /** Used to format dates. */
  dates: "en-GB",
  timeZone: "America/Los_Angeles",
} as const;
