import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { decodeHtmlEntities } from "./decodeHtmlEntities";
import type { LinkCardMetadata } from "./linkcardCache";

const PUBLIC_DIR = path.resolve("public");
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_FAVICON_BYTES = 100 * 1024;
/** Cards show images at 84px. This is enough for a screen at 3x. */
const IMAGE_SIZE = 252;

const FAVICON_EXTENSIONS: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
  "image/x-icon": ".ico",
  "image/vnd.microsoft.icon": ".ico",
};

const request = (url: string, timeout: number) =>
  fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    },
    signal: AbortSignal.timeout(timeout),
  });

export const resizeImage = (image: Buffer) =>
  sharp(image)
    .resize(IMAGE_SIZE, IMAGE_SIZE, { fit: "cover" })
    .webp({ quality: 80 })
    .toBuffer();

/** Saves an image in public/ and returns its address, or "" if it can't. */
export async function downloadAsset(
  sourceUrl: string,
  kind: "image" | "favicon",
): Promise<string> {
  try {
    const response = await request(sourceUrl, 10_000);
    const [type] = (response.headers.get("content-type") ?? "").split(";");
    if (!response.ok || !type.startsWith("image/")) return "";

    const original = Buffer.from(await response.arrayBuffer());
    const limit = kind === "image" ? MAX_IMAGE_BYTES : MAX_FAVICON_BYTES;
    if (!original.length || original.length > limit) return "";

    const stem = createHash("sha256")
      .update(sourceUrl)
      .digest("hex")
      .slice(0, 16);
    const extension =
      kind === "image"
        ? ".webp"
        : (FAVICON_EXTENSIONS[type.trim().toLowerCase()] ?? ".bin");
    const address = `/linkcard-cache/${kind}s/${stem}${extension}`;
    const file = path.join(PUBLIC_DIR, address);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      kind === "image" ? await resizeImage(original) : original,
    );
    return address;
  } catch {
    return "";
  }
}

/** Returns null when the site didn't answer with the page itself. */
export async function fetchLinkCardMetadata(
  targetUrl: string,
): Promise<LinkCardMetadata | null> {
  let html: string;
  try {
    const response = await request(targetUrl, 15_000);
    if (!response.ok) return null;
    html = await response.text();
  } catch {
    return null;
  }

  const find = (...patterns: RegExp[]) => {
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match) return decodeHtmlEntities(match[1].trim());
    }
    return "";
  };
  const resolve = (address: string) =>
    address ? (URL.parse(address, targetUrl)?.href ?? "") : "";

  const imageOrigin = resolve(
    find(
      /<meta[^>]*property="og:image"[^>]*content="([^"]*)"[^>]*>/i,
      /<meta[^>]*content="([^"]*)"[^>]*property="og:image"[^>]*>/i,
    ),
  );
  const faviconOrigin = resolve(
    find(
      /<link[^>]*rel="icon"[^>]*href="([^"]*)"[^>]*>/i,
      /<link[^>]*href="([^"]*)"[^>]*rel="icon"[^>]*>/i,
    ) || "/favicon.ico",
  );
  const [image, favicon] = await Promise.all([
    imageOrigin && downloadAsset(imageOrigin, "image"),
    downloadAsset(faviconOrigin, "favicon").then(
      (address) =>
        address ||
        downloadAsset(
          `https://www.google.com/s2/favicons?domain=${new URL(targetUrl).hostname}&sz=64`,
          "favicon",
        ),
    ),
  ]);

  return {
    title: find(/<title[^>]*>([^<]+)<\/title>/i),
    description: find(
      /<meta[^>]*name="description"[^>]*content="([^"]*)"[^>]*>/i,
      /<meta[^>]*content="([^"]*)"[^>]*name="description"[^>]*>/i,
      /<meta[^>]*property="og:description"[^>]*content="([^"]*)"[^>]*>/i,
    ),
    image,
    imageOrigin,
    favicon,
    faviconOrigin,
    fetchedAt: new Date().toISOString(),
  };
}
