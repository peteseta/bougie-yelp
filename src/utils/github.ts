export interface ContributionDay {
  date: Date;
  count: number;
  /** How busy the day was, from 0 to 4, as GitHub shades it. */
  level: number;
}

const users = new Map<string, Promise<ContributionDay[]>>();

/** Every day of the last year, oldest first. Empty if GitHub can't be reached. */
export function getContributions(user: string) {
  const cached = users.get(user);
  if (cached) return cached;
  const days = fetchContributions(user).catch((error: unknown) => {
    console.error("Error fetching GitHub contributions:", error);
    return [];
  });
  users.set(user, days);
  return days;
}

/**
 * Reads the calendar that profile pages load. GitHub's API has the same
 * numbers but needs a token.
 */
async function fetchContributions(user: string): Promise<ContributionDay[]> {
  const response = await fetch(
    `https://github.com/users/${user}/contributions`,
    { signal: AbortSignal.timeout(10_000) },
  );
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  const html = await response.text();

  const counts = new Map(
    [...html.matchAll(/<tool-tip[^>]*\sfor="([^"]+)"[^>]*>\s*([\d,]+)/g)].map(
      ([, id, count]) => [id, Number(count.replaceAll(",", ""))],
    ),
  );
  const attribute = (tag: string, name: string) =>
    tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? "";

  const days = [...html.matchAll(/<td[^>]*\sdata-date=[^>]*>/g)].map(
    ([tag]) => ({
      date: new Date(attribute(tag, "data-date")),
      count: counts.get(attribute(tag, "id")) ?? 0,
      level: Number(attribute(tag, "data-level")),
    }),
  );
  if (!days.length) throw new Error("No calendar in GitHub's answer");
  return days.sort((a, b) => a.date.getTime() - b.date.getTime());
}
