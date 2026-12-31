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
    /** From each line to the next, in em. Leave it out for the menu's own. */
    leading: [1],
    description: "Things that I’ve built, and some that I wish I had.",
  },
  {
    id: "music",
    label: "music & audio engineering",
    lines: ["music &", "audio", "engineering"],
    // Room between the piano roll and the limiter, and then hardly any between
    // the two lines inside the limiter.
    leading: [0.94, 0.72],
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
