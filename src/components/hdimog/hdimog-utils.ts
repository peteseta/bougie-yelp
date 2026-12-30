import "@styles/chart-palette.css";
import type { MetricKey, MetricMeta, AccessStatus } from "./hdimog-types";
import { COUNTRIES, COUNTRIES_BY_ISO3 } from "./hdimog-data";

export const COLORS = {
  accessible: "var(--chart-green)",
  inaccessible: "var(--chart-red)",
  selected: "var(--chart-amber)",
  noData: "var(--chart-empty)",
  hover: "var(--accent)",
  card: "var(--surface)",
  border: "var(--line)",
  text: "var(--ink)",
  textLight: "var(--ink-soft)",
  textFaint: "var(--ink-muted)",
  accent: "var(--accent)",
  bg: "var(--paper)",
} as const;

export const FONT_UI = "var(--font-ui)";
export const FONT_MONO = "var(--font-code)";

/** A color with `percent` opacity. */
export const fade = (color: string, percent: number) =>
  `color-mix(in srgb, ${color} ${percent}%, transparent)`;

export const METRIC_META: Record<MetricKey, MetricMeta> = {
  hdi: {
    label: "HDI",
    description:
      "Human Development Index — composite of health, education, income (0–1, higher = better)",
    higherIsBetter: true,
    format: (v) => v.toFixed(3),
  },
  gini: {
    label: "Gini",
    description:
      "Gini coefficient — income inequality (0–100, lower = more equal)",
    higherIsBetter: false,
    format: (v) => v.toFixed(1),
  },
  gdpPerCapita: {
    label: "GDP/capita",
    description: "GDP per capita, PPP (current international $)",
    higherIsBetter: true,
    format: (v) =>
      v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${Math.round(v)}`,
  },
  lifeExpectancy: {
    label: "Life exp.",
    description: "Life expectancy at birth (years)",
    higherIsBetter: true,
    format: (v) => `${v.toFixed(1)}yr`,
  },
  co2PerCapita: {
    label: "CO₂/capita",
    description: "CO₂ emissions per capita (tonnes, lower = cleaner)",
    higherIsBetter: false,
    format: (v) => `${v.toFixed(1)}t`,
  },
};

export function flagEmoji(iso2: string): string {
  return iso2
    .toUpperCase()
    .split("")
    .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
    .join("");
}

export function computeAccessMap(
  passportIso3: string,
  metric: MetricKey,
): Record<string, AccessStatus> {
  const passport = COUNTRIES_BY_ISO3.get(passportIso3);
  const passportValue = passport?.[metric] ?? null;
  const meta = METRIC_META[metric];
  const result: Record<string, AccessStatus> = {};

  for (const country of COUNTRIES) {
    if (country.iso3 === passportIso3) {
      result[country.iso3] = "selected";
      continue;
    }
    const val = country[metric];
    if (passportValue === null || val === null) {
      result[country.iso3] = "no-data";
      continue;
    }
    // higherIsBetter=true: accessible if target <= passport (they are less developed)
    // higherIsBetter=false (Gini, CO2): accessible if target >= passport (they are less equal/clean)
    const accessible = meta.higherIsBetter
      ? val <= passportValue
      : val >= passportValue;
    result[country.iso3] = accessible ? "accessible" : "inaccessible";
  }
  return result;
}

export function countAccess(accessMap: Record<string, AccessStatus>) {
  let accessible = 0;
  let inaccessible = 0;
  let noData = 0;
  for (const status of Object.values(accessMap)) {
    if (status === "accessible") accessible++;
    else if (status === "inaccessible") inaccessible++;
    else if (status === "no-data") noData++;
  }
  return { accessible, inaccessible, noData };
}
