import { navigate } from "astro:transitions/client";

/*
 * Links marked with data-go-back return to the last page on this site. Their
 * own href is where they lead when there isn't one.
 */
const KEY = "prevPageUrl";
const pageKey = (url: URL) => url.pathname + url.search;

function previousPage(): string | null {
  for (const value of [sessionStorage.getItem(KEY), document.referrer]) {
    if (!value) continue;
    const url = URL.parse(value, location.origin);
    if (
      url?.origin === location.origin &&
      pageKey(url) !== pageKey(new URL(location.href))
    )
      return url.href;
  }
  return null;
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
    const target = previousPage();
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    void navigate(target, { history: "replace" });
  },
  { capture: true },
);
