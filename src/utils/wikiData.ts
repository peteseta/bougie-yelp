import type { CollectionEntry } from "astro:content";
import { formatCalendarDate } from "./formatDate";

const SPOTIFY = "https://open.spotify.com";

export type Release = CollectionEntry<"releases">;

export interface ReleaseGroup {
  id: string;
  heading: string;
  kind: Release["data"]["kind"];
  releases: Release[];
}

export interface WikiRevision {
  timestamp: string;
  user: string;
  bytes: string;
  diff: string;
  minor: boolean;
  summary: string;
}

export interface Reference {
  title: string;
  href: string;
  /** Who made it and when, for a record. */
  credit?: string;
}

/** The columns of the table of songs that say yes or no. */
export const CREDITS = ["Produced", "Mixed", "Mastered"] as const;

export interface Note {
  letter: string;
  name: string;
  text: string;
  /** The ids of the records and Spotify tracks that it's about. */
  uses: string[];
}

const list = new Intl.ListFormat("en", { type: "conjunction" });

/** The lettered notes in the table of songs, in the order they come up. */
export function buildNotes(releases: Release[]): Note[] {
  const notes = new Map<string, Note>();
  const add = (name: string, use: string, text: string) => {
    const letter = String.fromCharCode(97 + notes.size);
    const note = notes.get(name) ?? { letter, name, text, uses: [] };
    note.uses.push(use);
    notes.set(name, note);
  };
  for (const { id, data } of releases) {
    if (data.omits)
      add(
        data.title,
        id,
        `Excludes ${list.format(data.omits.map((title) => `"${title}"`))}, on which Setabandhu is not credited.`,
      );
    for (const { track, remixedBy } of data.songs)
      if (remixedBy)
        add(
          remixedBy,
          track,
          `Setabandhu produced the original song. This version is a remix by ${remixedBy}.`,
        );
  }
  return [...notes.values()];
}

export const albumHref = ({ id }: Release) => `${SPOTIFY}/album/${id}`;

/** Genuine MediaWiki source generated from releases.json for "View source". */
export function buildWikitext(
  groups: ReleaseGroup[],
  tableReleases: Release[],
  references: Reference[],
  notes: Note[],
): string {
  const discography = groups
    .map(
      ({ heading, kind, releases }) =>
        `=== ${heading} ===\n` +
        releases
          .map((release) => {
            const title =
              kind === "Single"
                ? `"${release.data.title}"`
                : `''${release.data.title}''`;
            return `* [${albumHref(release)} ${title}] by ${release.data.artists} (${formatCalendarDate(release.data.date)})${release.data.from ? `, from ''${release.data.from}''` : ""}`;
          })
          .join("\n"),
    )
    .join("\n\n");

  /** The first use of a note has its text, and the rest its name. */
  const efn = (use: string) => {
    const note = notes.find(({ uses }) => uses.includes(use));
    if (!note) return "";
    const text = note.uses[0] === use ? `|${note.text}` : "";
    return `{{efn|name=${note.name}${text}}}`;
  };
  const table = tableReleases
    .map(({ id, data }) => {
      const credits = (track: string) =>
        CREDITS.map((credit) => {
          if (!data.credits.includes(credit)) return "{{no}}";
          const note = credit === "Produced" ? efn(track) : "";
          return note ? `{{yes|Yes${note}}}` : "{{yes}}";
        }).join(" || ");
      return (
        `|-\n! colspan="${2 + CREDITS.length}" | ${data.kind === "Single" ? `"${data.title}"` : `''${data.title}''`} (${data.artists}, ${data.date.getUTCFullYear()})${efn(id)}\n` +
        data.songs
          .map(
            (song) =>
              `|-\n| [${SPOTIFY}/track/${song.track} "${song.title}"] || ${song.length} || ${credits(song.track)}`,
          )
          .join("\n")
      );
    })
    .join("\n");

  const cite = ({ href, title, credit }: Reference) =>
    `<ref>{{cite web |url=${href} |title=${title} |website=Spotify |access-date=31 December 2026}}${credit ? ` ${credit}.` : ""}</ref>`;

  return [
    "{{Short description|Production discography of record producer Pete Seta}}",
    "{{Infobox musical artist",
    "| name            = Pete Seta",
    "| image           = Setabandhu 2017.jpg",
    "| caption         = Setabandhu in 2017",
    "| background      = non_performing_personnel",
    "| alias           = Pete Setabandhu",
    "| occupation      = {{flatlist|",
    "* Record producer",
    "* Mixing engineer",
    "* Mastering engineer",
    "}}",
    "| origin          = Vancouver; Bangkok",
    "| years_active    = 2018–present",
    "| associated_acts = Blanket Theory, Maud, WLLIS, BELT",
    "}}",
    "",
    `'''Pete Setabandhu''', also known professionally as '''Pete Seta''', is a record producer, mixing engineer, and mastering engineer based in Vancouver and Bangkok. Active in music production since around 2018, he released his first track on Spotify, "Paradise", in June 2022 in collaboration with Maud and WLLIS.${cite(references[0])} The trio followed with the album ''Virtues'' in September 2023.${cite(references[1])}`,
    "",
    `Setabandhu began working with professional clients in August 2024. Since then, his credits have included mixing and mastering the extended play (EP) ''The First Notch'' by BELT,${cite(references[2])} and producing, mixing, and mastering ''Blanket Theory 1'' by Blanket Theory.${cite(references[3])} As of late 2026, releases featuring his work have accumulated over 60,000 streams on Spotify.${cite(references[4])}`,
    "",
    "== Discography ==",
    discography,
    "",
    "== Songs and credits ==",
    '{| class="wikitable"',
    `! Song !! Length !! ${CREDITS.join(" !! ")}`,
    table,
    "|}",
    "",
    "== Commercial availability ==",
    "{{Advert|section}}",
    "Setabandhu is reportedly available for freelance production, mixing, and mastering across genres, working from reference tracks and adapting to independent artists' budgets. Inquiries regarding new releases, unmixed demos, or live drums with heavy bleed may be directed to [mailto:petesetabandhu@gmail.com petesetabandhu@gmail.com].",
    "",
    "== Notes ==",
    "{{Notelist}}",
    "",
    "== References ==",
    "{{Reflist}}",
    "",
    "== External links ==",
    `* [${SPOTIFY}/artist/464E8SAE5JK6cdJkQufFJQ Pete Seta] on Spotify`,
    `* [${SPOTIFY}/playlist/7g3cxHkRpMEZfmA0No0CVr Selected discography], a playlist`,
    "",
    "[[Category:Record production discographies]]",
    "[[Category:Canadian record producers]]",
    "[[Category:Thai record producers]]",
    "[[Category:Audio engineers]]",
    "[[Category:Living people]]",
  ].join("\n");
}

/** Revision history derived from the actual release dates for "View history". */
export function buildRevisions(releases: Release[]): WikiRevision[] {
  return [
    {
      timestamp: "08:58, 31 December 2026",
      user: "PeteSeta",
      bytes: "5,934 bytes",
      diff: "+1,122",
      minor: false,
      summary:
        "/* Commercial availability */ New section, and expanded the lead",
    },
    {
      timestamp: "18:34, 30 December 2026",
      user: "PeteSeta",
      bytes: "4,812 bytes",
      diff: "+184",
      minor: true,
      summary: "Updated reference access dates and formatting",
    },
    ...releases.map((release, index) => ({
      timestamp: `14:${String(12 + index * 7).padStart(2, "0")}, ${formatCalendarDate(release.data.date)}`,
      user: "PeteSeta",
      bytes: `${(4628 - index * 512).toLocaleString("en-US")} bytes`,
      diff: `+${410 + release.data.songs.length * 64}`,
      minor: false,
      summary: `/* Discography */ Added ${release.data.kind === "Single" ? `"${release.data.title}"` : release.data.title} (${release.data.artists})`,
    })),
  ];
}
