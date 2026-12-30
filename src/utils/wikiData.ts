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

export const albumHref = ({ id }: Release) => `${SPOTIFY}/album/${id}`;

/** Genuine MediaWiki source generated from releases.json for "View source". */
export function buildWikitext(
  groups: ReleaseGroup[],
  tableReleases: Release[],
  references: Release[],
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
            return `* [${albumHref(release)} ${title}] by ${release.data.artists} (${formatCalendarDate(release.data.date)})`;
          })
          .join("\n"),
    )
    .join("\n\n");

  const table = tableReleases
    .map(
      ({ data }) =>
        `|-\n! colspan="3" | ${data.kind === "Single" ? `"${data.title}"` : `''${data.title}''`} (${data.artists}, ${data.date.getUTCFullYear()})\n` +
        data.songs
          .map(
            (song) =>
              `|-\n| [${SPOTIFY}/track/${song.track} "${song.title}"] || ${song.length} || ${data.role}`,
          )
          .join("\n"),
    )
    .join("\n");

  const cite = (release: Release) =>
    `<ref>{{cite web |url=${albumHref(release)} |title=${release.data.title} |website=Spotify |access-date=30 December 2026}}</ref>`;

  return [
    "{{Short description|Production discography of record producer Pete Seta}}",
    "{{Infobox musical artist",
    "| name            = Pete Seta",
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
    `'''Pete Seta''' is a record producer based in Vancouver and Bangkok. He also works as a mixing and mastering engineer. He has produced music since about 2018. In June 2022, he released his first song on Spotify, "Paradise", with Maud and WLLIS.${cite(references[0])} The three of them released an album called ''Virtues'' in September 2023.${cite(references[1])}`,
    "",
    `He started working with professional clients in August 2024. Since then, he has mixed and mastered an EP by BELT called ''The First Notch''.${cite(references[2])} He has also produced, mixed and mastered an EP by Blanket Theory called ''Blanket Theory 1''.${cite(references[3])}`,
    "",
    "== Discography ==",
    discography,
    "",
    "== Songs and credits ==",
    '{| class="wikitable"',
    "! Song !! Length !! Role",
    table,
    "|}",
    "<small>This table leaves out two songs on ''Virtues'' because he isn't credited on them.</small>",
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
