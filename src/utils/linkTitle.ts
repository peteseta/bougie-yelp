import { readCache } from "./linkcardCache";

const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Whether some words are the name of the site: "RAND" or "SELC" in full. */
function namesSite(words: string, host: string) {
  const name = letters(words);
  const domain = host.split(".").at(-2) ?? host;
  const initials = letters(
    words
      .split(/\s+/)
      .map(([first]) => first)
      .join(""),
  );
  return (
    (name.length > 2 && letters(host).includes(name)) ||
    (domain.length > 3 &&
      words.length < 40 &&
      name.includes(letters(domain))) ||
    (initials.length > 2 && initials === domain)
  );
}

/** Text from another site, without the dots we don't use as separators. */
export const withoutDots = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/ [·•] /g, " - ")
    .trim();

/**
 * The title a site gives a page, without the site's own name at the end. We
 * always show where a link goes next to it.
 */
export function getLinkTitle(url: string) {
  const host = new URL(url).hostname.replace(/^www\./, "");
  const title = withoutDots(readCache()[url]?.title ?? "");
  const [, start, end] = title.match(/^(.+) [-–—|] (.+)$/) ?? [];
  return (end && namesSite(end, host) ? start : title) || host;
}
