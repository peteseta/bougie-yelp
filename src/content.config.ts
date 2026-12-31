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
      type: z.enum(["weblog", "devlog", "writing"]),
      /** Puts the post on that section's page, as well as in the blog. */
      section: z.enum(POST_SECTIONS),
      pubDatetime: z.date(),
      modDatetime: z.date().optional().nullable(),
      title: z.string(),
      featured: z.boolean().optional(),
      draft: z.boolean().optional(),
      ogImage: image()
        .refine((img) => img.width >= 1200 && img.height >= 630, {
          message: "OpenGraph image must be at least 1200 X 630 pixels!",
        })
        .or(z.string())
        .optional(),
      description: z.string(),
      canonicalURL: z.string().optional(),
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
      /** Logos to show, by their file names in assets/tools. */
      tools: z.array(z.string()).default([]),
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
    /** What Pete did on it. Each is a column in the table of songs. */
    credits: z.array(z.enum(["Produced", "Mixed", "Mastered"])),
    /** The album or EP that a single is also on. The table of songs has it there. */
    from: z.string().optional(),
    /** Songs on it that Pete isn't credited on. A note says they're left out. */
    omits: z.array(z.string()).optional(),
    songs: z.array(
      z.object({
        title: z.string(),
        length: z.string(),
        /** Spotify track. */
        track: z.string(),
        /** Someone else who remixed it. A note says Pete produced the original. */
        remixedBy: z.string().optional(),
        /** A clip in public/, such as /previews/mother.mp3. */
        preview: z.string().optional(),
      }),
    ),
  }),
});

export const collections = { blog, work, releases };
