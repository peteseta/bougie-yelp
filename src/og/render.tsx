import { readFile } from "node:fs/promises";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import type { ReactNode } from "react";
import satori from "satori";
import tokens from "@styles/tokens.css?raw";

/* Social previews: 1200 x 630 images in the site's own type and colors. */
const SIZE = { width: 1200, height: 630 };
const PADDING = 76;
export const CONTENT_WIDTH = SIZE.width - 2 * PADDING;
const FAMILY = "Google Sans Flex Rounded";

/** The light value of a color in tokens.css. */
function token(name: string) {
  const value = tokens.match(
    new RegExp(`--${name}:\\s*light-dark\\((#[0-9a-f]{3,8}),`),
  )?.[1];
  if (!value) throw new Error(`tokens.css has no color called --${name}`);
  return value;
}
export const COLORS = {
  paper: token("paper"),
  ink: token("ink"),
  muted: token("ink-muted"),
  idle: token("ink-idle"),
};

// Satori can't read WOFF2, so these are TTF copies of the bold weight.
const fonts = Promise.all(
  ["latin", "latin-ext"].map(async (subset) => ({
    name: subset === "latin" ? FAMILY : `${FAMILY} Ext`,
    data: await readFile(
      path.resolve(
        `src/assets/fonts/google-sans-flex-rounded-${subset}-700.ttf`,
      ),
    ),
    weight: 700 as const,
  })),
);

export async function renderPreview(children: ReactNode) {
  const svg = await satori(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        padding: PADDING,
        background: COLORS.paper,
        color: COLORS.ink,
        fontFamily: `"${FAMILY}", "${FAMILY} Ext"`,
        fontWeight: 700,
      }}
    >
      {children}
    </div>,
    { ...SIZE, fonts: await fonts },
  );
  // Satori has already turned the text into shapes. Scanning the computer's
  // own fonts would add over two seconds to every image.
  const png = new Resvg(svg, { font: { loadSystemFonts: false } })
    .render()
    .asPng();
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png" },
  });
}
