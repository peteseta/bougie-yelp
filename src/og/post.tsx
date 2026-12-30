import { SITE } from "@config";
import { getSection } from "@data/sections";
import { formatLongDate } from "@utils/formatDate";
import type { CollectionEntry } from "astro:content";
import { COLORS, renderPreview } from "./render";

const titleSize = (title: string) =>
  title.length < 28 ? 112 : title.length < 60 ? 88 : 68;

export function renderPostPreview({ data }: CollectionEntry<"blog">) {
  // The font has the micro sign, but not the Greek letter that looks the same.
  const title = data.title.replaceAll("\u03bc", "\u00b5");
  const details = { display: "flex", fontSize: 34, color: COLORS.muted };
  return renderPreview(
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={details}>{getSection(data.section).label}</div>
      <div
        style={{
          display: "flex",
          flexGrow: 1,
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "block",
            fontSize: titleSize(title),
            lineHeight: 1.1,
            lineClamp: 4,
            wordBreak: "break-word",
          }}
        >
          {title}
        </div>
      </div>
      <div style={{ ...details, justifyContent: "space-between" }}>
        <span>{new URL(SITE.website).hostname}</span>
        <span>{formatLongDate(data.pubDatetime)}</span>
      </div>
    </div>,
  );
}
