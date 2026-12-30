/*
 * The theme itself is set by an inline script in ThemeScript.astro, before the
 * first paint. This handles the toggle and keeps everything else in step.
 */
type Theme = "light" | "dark";

const root = document.documentElement;
const system = matchMedia("(prefers-color-scheme: dark)");

function savedTheme(): string | null {
  try {
    return localStorage.getItem("theme");
  } catch {
    return null;
  }
}

function reflect() {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  for (const toggle of document.querySelectorAll("[data-theme-toggle]"))
    toggle.setAttribute("aria-label", `Switch to ${next} mode`);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", getComputedStyle(document.body).backgroundColor);
}

function setTheme(theme: Theme) {
  root.dataset.theme = theme;
  reflect();
  document.dispatchEvent(new Event("theme:change"));
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  if (!event.target.closest("[data-theme-toggle]")) return;
  const theme: Theme = root.dataset.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // The theme still changes for this visit.
  }
  setTheme(theme);
});

system.addEventListener("change", () => {
  if (!savedTheme()) setTheme(system.matches ? "dark" : "light");
});

document.addEventListener("astro:before-swap", (event) => {
  event.newDocument.documentElement.dataset.theme = root.dataset.theme;
});
document.addEventListener("astro:after-swap", reflect);
reflect();
