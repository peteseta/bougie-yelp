/** The five words on the home page, in order. */
export const SECTIONS = [
  {
    id: "ai-safety-fieldbuilding",
    label: "AI safety fieldbuilding",
    /** How the label breaks when it is large on a narrow screen. */
    lines: ["AI safety", "fieldbuilding"],
    description:
      "Writing and links about AI safety, and why more people should work on it.",
  },
  {
    id: "software-engineering",
    label: "software engineering",
    lines: ["software", "engineering"],
    /** Line height when it breaks. Leave it out for the menu's own. */
    leading: 1,
    description: "Things that I’ve built, and some that I wish I had.",
  },
  {
    id: "music",
    label: "music & audio engineering",
    lines: ["music &", "audio", "engineering"],
    // 14 rows of its piano roll. Any closer and the lines run into each other.
    leading: 0.875,
    description: "Music that I’ve produced, mixed and mastered.",
  },
  {
    id: "blog",
    label: "blog",
    lines: ["blog"],
    description: "Everything that I’ve written, and links that I’ve liked.",
  },
  {
    id: "about",
    label: "about",
    lines: ["about"],
    description: "How to reach me, and what I study.",
  },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/** Sections that posts can belong to. Every post is in the blog as well. */
export const POST_SECTIONS = [
  "blog",
  "software-engineering",
  "ai-safety-fieldbuilding",
] as const satisfies readonly SectionId[];

export type PostSection = (typeof POST_SECTIONS)[number];

export function getSection(id: SectionId) {
  const section = SECTIONS.find((section) => section.id === id);
  if (!section) throw new Error(`Unknown section: ${id}`);
  return section;
}

export const sectionHref = (id: SectionId) => `/${id}/`;
