import { SECTIONS, type SectionId } from "@data/sections";
import { COLORS, CONTENT_WIDTH, renderPreview } from "./render";

const AWAKE = 104;
/** Roughly how wide a letter is, as a share of the font size. */
const LETTER = 0.56;

/** The home page's menu. For a section's page, its word is awake. */
export function renderMenuPreview(awake?: SectionId) {
  const resting = awake ? 46 : 66;
  return renderPreview(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        height: "100%",
      }}
    >
      {SECTIONS.map(({ id, label }) => {
        const size =
          id === awake
            ? Math.min(AWAKE, CONTENT_WIDTH / (label.length * LETTER))
            : resting;
        return (
          <div
            key={id}
            style={{
              fontSize: size,
              lineHeight: 1.32,
              color: !awake || id === awake ? COLORS.ink : COLORS.idle,
            }}
          >
            {label}
          </div>
        );
      })}
    </div>,
  );
}
