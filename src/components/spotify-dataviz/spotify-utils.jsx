import "@styles/chart-palette.css";

export const FONT = "var(--font-ui)";
export const CODE_FONT = "var(--font-code)";

export function fm(m) {
  if (!m) return "";
  const [y, mo] = m.split("-");
  const n = [
    "",
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${n[+mo]} '${y.slice(2)}`;
}

export const COLORS = {
  text: "var(--ink)",
  textLight: "var(--ink-soft)",
  textFaint: "var(--ink-muted)",
  textGhost: "var(--chart-empty)",
  card: "var(--surface)",
  border: "var(--line)",
  accent: "var(--chart-red)",
  accentSoft: "color-mix(in srgb, var(--chart-red) 10%, transparent)",
  green: "var(--chart-green)",
  blue: "var(--chart-blue)",
  purple: "var(--chart-purple)",
  warm: "var(--chart-amber)",
  genres: {
    indie: "var(--chart-green)",
    pop: "var(--chart-red)",
    electronic: "var(--chart-blue)",
    "r&b": "var(--chart-purple)",
    "hip-hop": "var(--chart-amber)",
    rock: "var(--chart-rose)",
    jazz: "var(--chart-olive)",
  },
  themes: {
    love: "var(--chart-red)",
    heartbreak: "var(--chart-blue)",
    empowerment: "var(--chart-amber)",
    escapism: "var(--chart-purple)",
    nostalgia: "var(--chart-green)",
  },
};

export function ChartTooltip({ active, payload, label, colors }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: colors.card,
        border: `1px solid ${colors.border}`,
        borderRadius: 6,
        padding: "8px 12px",
        fontSize: 12,
        boxShadow: "0 4px 20px color-mix(in srgb, var(--ink) 10%, transparent)",
      }}
    >
      <div
        style={{
          fontWeight: 600,
          color: colors.text,
          marginBottom: 2,
          fontFamily: FONT,
        }}
      >
        {fm(label)}
      </div>
      {payload.map((p, i) => (
        <div
          key={i}
          style={{
            color: p.color || colors.textLight,
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: p.color,
              display: "inline-block",
            }}
          />
          {p.name}:{" "}
          {typeof p.value === "number"
            ? p.name === "sentiment"
              ? p.value.toFixed(3)
              : p.value
            : p.value}
        </div>
      ))}
    </div>
  );
}

export function Annotation({ children, style, colors }) {
  return (
    <div
      style={{
        fontSize: 11,
        color: colors.textFaint,
        fontFamily: FONT,
        letterSpacing: "0.01em",
        lineHeight: 1.5,
        marginTop: 8,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function GenreLegend({ colors }) {
  return (
    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 10 }}>
      {Object.entries(colors.genres).map(([g, col]) => (
        <div
          key={g}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            fontSize: 11,
            color: colors.textLight,
          }}
        >
          <div
            style={{ width: 8, height: 8, borderRadius: 2, background: col }}
          />
          {g}
        </div>
      ))}
    </div>
  );
}
