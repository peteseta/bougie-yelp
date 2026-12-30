import { navigate } from "astro:transitions/client";

/*
 * Links marked with data-go-back return to the last page on this site, at the
 * place it was left. Their own href is where they lead when there isn't one.
 */
interface HistoryEntry {
  key: string;
  index: number;
  url: string | null;
}
/** Not in TypeScript's own types yet, nor in older browsers. */
interface Navigation {
  currentEntry: HistoryEntry | null;
  entries(): HistoryEntry[];
  traverseTo(key: string): unknown;
}
const { navigation } = window as { navigation?: Navigation };

const KEY = "prevPageUrl";
const isOtherPage = (value: string | null) => {
  const url = value && URL.parse(value);
  return (
    !!url &&
    url.origin === location.origin &&
    url.pathname + url.search !== location.pathname + location.search
  );
};

/** Goes back if it can, and says whether it did. */
function goBack(): boolean {
  if (navigation?.currentEntry) {
    // Links within this page have entries too, so skip past those.
    const entry = navigation
      .entries()
      .slice(0, navigation.currentEntry.index)
      .findLast(({ url }) => isOtherPage(url));
    if (entry) navigation.traverseTo(entry.key);
    return !!entry;
  }
  const last = [sessionStorage.getItem(KEY), document.referrer].find((url) =>
    isOtherPage(url),
  );
  if (last) void navigate(last, { history: "replace" });
  return !!last;
}

// Links within a page don't fire this, so they never count as the last page.
document.addEventListener("astro:before-preparation", () => {
  sessionStorage.setItem(KEY, location.href);
});

document.addEventListener(
  "click",
  (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    if (!event.target.closest("[data-go-back]")) return;
    if (!goBack()) return;
    event.preventDefault();
    event.stopPropagation();
  },
  { capture: true },
);
