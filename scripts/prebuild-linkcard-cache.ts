/**
 * Fetches a title, description and images for each new LinkCard address in the
 * posts, and saves them in src/data/linkcard-cache.json and public/. `pnpm
 * build` runs it first. An address that can't be fetched is tried again next
 * time, and its card shows the site's name until then.
 *
 *   pnpm linkcards             new addresses
 *   pnpm linkcards --refresh   also cards that have no image but should
 *
 * This runs with tsx, so it imports by path and not by alias.
 */
import fs from "node:fs";
import path from "node:path";
import { extractLinkCardUrls } from "../src/utils/extractLinkCardUrl";
import {
  downloadAsset,
  fetchLinkCardMetadata,
} from "../src/utils/fetchLinkCardMetadata";
import { readCache, writeCache } from "../src/utils/linkcardCache";

const BLOG_DIR = path.resolve(import.meta.dirname, "../src/content/blog");
const CONCURRENCY = 8;

/** Runs `task` on every item, a few at a time. */
async function each<T>(items: T[], task: (item: T) => Promise<void>) {
  const queue = [...items];
  const worker = async () => {
    for (let item; (item = queue.shift()); ) await task(item);
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}

const cache = readCache();
const urls = new Set(
  fs
    .readdirSync(BLOG_DIR, { recursive: true, encoding: "utf-8" })
    .filter((file) => /\.mdx?$/.test(file))
    .flatMap((file) =>
      extractLinkCardUrls(fs.readFileSync(path.join(BLOG_DIR, file), "utf-8")),
    ),
);
const missing = [...urls].filter((url) => !cache[url]);
console.log(`${missing.length} new link cards to fetch`);
await each(missing, async (url) => {
  const metadata = await fetchLinkCardMetadata(url);
  if (metadata) cache[url] = metadata;
  console.log(metadata ? `  ${metadata.title || url}` : `  Failed: ${url}`);
});

if (process.argv.includes("--refresh")) {
  const cards = Object.values(cache).filter(
    ({ image, imageOrigin }) => !image && imageOrigin,
  );
  console.log(`${cards.length} images to try again`);
  await each(cards, async (card) => {
    card.image = await downloadAsset(card.imageOrigin, "image");
  });
}

writeCache(cache);
