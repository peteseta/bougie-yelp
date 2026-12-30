import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { defineConfig, fontProviders } from "astro/config";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { SITE } from "./src/config";
import rehypeDemoteHeadings from "./src/utils/rehypeDemoteHeadings";

type LocalFont = Parameters<
  ReturnType<typeof fontProviders.local>["resolveFont"]
>[0];
type Variant = NonNullable<LocalFont["options"]>["variants"][number];
type UnicodeRange = NonNullable<Variant["unicodeRange"]>;

const LATIN: UnicodeRange = [
  "U+0000-00FF",
  "U+0131",
  "U+0152-0153",
  "U+02BB-02BC",
  "U+02C6",
  "U+02DA",
  "U+02DC",
  "U+0304",
  "U+0308",
  "U+0329",
  "U+2000-206F",
  "U+20AC",
  "U+2122",
  "U+2191",
  "U+2193",
  "U+2212",
  "U+2215",
  "U+FEFF",
  "U+FFFD",
];
const LATIN_EXT: UnicodeRange = [
  "U+0100-02BA",
  "U+02BD-02C5",
  "U+02C7-02CC",
  "U+02CE-02D7",
  "U+02DD-02FF",
  "U+1D00-1DBF",
  "U+1E00-1E9F",
  "U+1EF2-1EFF",
  "U+2020",
  "U+20A0-20AB",
  "U+20AD-20C0",
  "U+2113",
  "U+2C60-2C7F",
  "U+A720-A7FF",
];

/** One variable font, split in two so most pages only load the first file. */
function latin(
  path: (subset: string) => string,
  weight: string,
  style: "normal" | "italic" = "normal",
): [Variant, Variant] {
  return [
    { src: [path("latin")], weight, style, unicodeRange: LATIN },
    { src: [path("latin-ext")], weight, style, unicodeRange: LATIN_EXT },
  ];
}

// https://astro.build/config
export default defineConfig({
  site: SITE.website,
  output: "static",
  trailingSlash: "ignore",
  // Keeps the spaces between inline elements that sit on separate lines.
  compressHTML: true,
  scopedStyleStrategy: "where",
  integrations: [react(), mdx(), sitemap()],
  fonts: [
    {
      name: "Google Sans Flex Rounded",
      cssVariable: "--font-rounded",
      provider: fontProviders.local(),
      fallbacks: ["ui-rounded", "system-ui", "sans-serif"],
      options: {
        variants: [
          ...latin(
            (subset) =>
              `./src/assets/fonts/google-sans-flex-rounded-${subset}.woff2`,
            "400 900",
          ),
        ],
      },
    },
    {
      name: "Source Serif 4",
      cssVariable: "--font-serif",
      provider: fontProviders.local(),
      fallbacks: ["Georgia", "serif"],
      options: {
        variants: [
          ...latin(
            (subset) =>
              `@fontsource-variable/source-serif-4/files/source-serif-4-${subset}-wght-normal.woff2`,
            "200 900",
          ),
          ...latin(
            (subset) =>
              `@fontsource-variable/source-serif-4/files/source-serif-4-${subset}-wght-italic.woff2`,
            "200 900",
            "italic",
          ),
        ],
      },
    },
    {
      name: "JetBrains Mono",
      cssVariable: "--font-monospace",
      provider: fontProviders.local(),
      fallbacks: ["ui-monospace", "monospace"],
      options: {
        variants: [
          ...latin(
            (subset) =>
              `@fontsource-variable/jetbrains-mono/files/jetbrains-mono-${subset}-wght-normal.woff2`,
            "100 800",
          ),
        ],
      },
    },
  ],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [rehypeKatex, rehypeDemoteHeadings],
    }),
    shikiConfig: {
      themes: { light: "min-light", dark: "min-dark" },
      wrap: true,
    },
  },
  vite: {
    optimizeDeps: {
      exclude: ["@resvg/resvg-js"],
    },
  },
});
