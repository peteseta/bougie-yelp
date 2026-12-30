import { defineCollection, reference } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";
import { SITE } from "@config";
import { POST_SECTIONS } from "@data/sections";

const blog = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/blog" }),
  schema: ({ image }) =>
    z.object({
      author: z.string().default(SITE.author),
      type: z.enum(["weblog", "devlog", "writing"]).optional(),
      /** Puts the post on that section's page, as well as in the blog. */
      section: z.enum(POST_SECTIONS).default("blog"),
      pubDatetime: z.date(),
      modDatetime: z.date().optional().nullable(),
      title: z.string(),
      featured: z.boolean().optional(),
      draft: z.boolean().optional(),
      tags: z.array(z.string()).default(["others"]),
      ogImage: image()
        .refine((img) => img.width >= 1200 && img.height >= 630, {
          message: "OpenGraph image must be at least 1200 X 630 pixels!",
        })
        .or(z.string())
        .optional(),
      description: z.string(),
      canonicalURL: z.string().optional(),
      editPost: z
        .object({
          disabled: z.boolean().optional(),
          url: z.string().optional(),
          text: z.string().optional(),
          appendFilePath: z.boolean().optional(),
        })
        .optional(),
    }),
});

/** Jobs and projects on the software engineering page. */
const work = defineCollection({
  loader: glob({ pattern: "*.mdx", base: "./src/content/work" }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      role: z.string(),
      dates: z.string(),
      link: z.object({ label: z.string(), href: z.url() }).optional(),
      order: z.number(),
      image: z.object({ src: image(), alt: z.string() }).optional(),
      devlog: reference("blog").optional(),
    }),
});

/** Records on the music page. */
const releases = defineCollection({
  loader: file("./src/data/releases.json"),
  schema: z.object({
    title: z.string(),
    kind: z.enum(["Album", "EP", "Single"]),
    artists: z.string(),
    date: z.coerce.date(),
    role: z.string(),
    /** Leaves the record out of the table of songs, when an album repeats it. */
    inTable: z.boolean().default(true),
    songs: z.array(
      z.object({
        title: z.string(),
        length: z.string(),
        /** Spotify track. */
        track: z.string(),
        /** A clip in public/, such as /previews/mother.mp3. */
        preview: z.string().optional(),
      }),
    ),
  }),
});

export const collections = { blog, work, releases };
