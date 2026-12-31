/*
 * Interactive Wikipedia Vector 2022 chrome for the music page:
 * - Sticky table of contents with scroll-spy, collapsible subsections, and hide/show
 * - Article / Talk / Read / View source / View history view switching
 * - In-page search dropdown for sections and songs
 * - Language and Tools popovers
 * - On desktop, widening to fill the window as it's scrolled to
 */
type WikiView = "read" | "talk" | "source" | "history";

interface SearchItem {
  label: string;
  detail: string;
  targetId: string;
}

/** Touch screens have their own width: see music.astro. */
const canExpand = matchMedia(
  "(hover: hover) and (prefers-reduced-motion: no-preference)",
);

let cleanup: (() => void) | null = null;
/** Whether someone has just arrived at the site, and isn't reloading or going back. */
let isFirstPage = performance
  .getEntriesByType("navigation")
  .some((entry) => (entry as PerformanceNavigationTiming).type === "navigate");

function mountWiki() {
  cleanup?.();
  cleanup = null;

  const root = document.querySelector<HTMLElement>("[data-wiki-root]");
  if (!root) return;

  const ac = new AbortController();
  const { signal } = ac;

  /*
   * The intro takes up fewer lines when the page is wider. Its height eases
   * from one to the other, or everything below would jump when a line goes.
   */
  const lead = root.querySelector<HTMLElement>("[data-wiki-lead]");
  const leadText = lead?.firstElementChild;
  if (lead && leadText) {
    const observer = new ResizeObserver(() => {
      const { height } = leadText.getBoundingClientRect();
      // It has none while another view is open.
      if (height) lead.style.height = `${height}px`;
    });
    observer.observe(leadText);
    signal.addEventListener("abort", () => observer.disconnect());
  }

  /** Widens the page as it gets closer to the top of the window. */
  function updateExpansion() {
    const start = root!.getBoundingClientRect().top + scrollY;
    const expand = canExpand.matches
      ? Math.min(1, Math.max(0, scrollY / start))
      : 0;
    root!.style.setProperty("--expand", String(expand));
  }

  /**
   * Sections move up while the page widens, so a link to one has to stop that
   * much earlier. Their scroll-margin-top adds --settle.
   */
  function allowForWidening(target: HTMLElement) {
    const expand = root!.style.getPropertyValue("--expand");
    lead?.style.removeProperty("height");
    const now = target.getBoundingClientRect().top;
    if (canExpand.matches) root!.style.setProperty("--expand", "1");
    const settled = target.getBoundingClientRect().top;
    root!.style.setProperty("--expand", expand);
    if (lead && leadText)
      lead.style.height = `${leadText.getBoundingClientRect().height}px`;
    target.style.setProperty("--settle", `${now - settled}px`);
  }
  root.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
      const target = link && document.getElementById(link.hash.slice(1));
      if (target) allowForWidening(target);
    },
    { capture: true, signal },
  );

  updateExpansion();
  // The browser went to the section in the address before the section's name at
  // the top had its font, and with it its height.
  const linked = isFirstPage && document.getElementById(location.hash.slice(1));
  if (linked)
    void document.fonts.ready.then(() =>
      requestAnimationFrame(() => {
        allowForWidening(linked);
        linked.scrollIntoView({ behavior: "instant" });
      }),
    );
  isFirstPage = false;
  window.addEventListener("scroll", updateExpansion, { passive: true, signal });
  window.addEventListener("resize", updateExpansion, { signal });
  canExpand.addEventListener("change", updateExpansion, { signal });

  const heading = root.querySelector<HTMLElement>("#firstHeading");
  const baseTitle =
    heading?.dataset.baseTitle ?? "Pete Seta production discography";
  const bodyGrid = root.querySelector<HTMLElement>("[data-wiki-body]");
  const tocSidebar = root.querySelector<HTMLElement>("[data-wiki-toc]");
  const tocPopover = root.querySelector<HTMLElement>("[data-wiki-toc-popover]");
  const searchForm = root.querySelector<HTMLFormElement>(
    "[data-wiki-search-form]",
  );
  const searchInput = root.querySelector<HTMLInputElement>(
    "[data-wiki-search-input]",
  );
  const searchResults = root.querySelector<HTMLElement>(
    "[data-wiki-search-results]",
  );
  const searchList = root.querySelector<HTMLUListElement>(
    "[data-wiki-search-list]",
  );
  const sourceTextarea = root.querySelector<HTMLTextAreaElement>(
    "[data-wiki-source-text]",
  );
  const noticeBanner = root.querySelector<HTMLElement>("[data-wiki-notice]");
  const noticeText = root.querySelector<HTMLElement>("[data-wiki-notice-text]");

  const views: Record<WikiView, HTMLElement | null> = {
    read: root.querySelector("[data-wiki-panel='read']"),
    talk: root.querySelector("[data-wiki-panel='talk']"),
    source: root.querySelector("[data-wiki-panel='source']"),
    history: root.querySelector("[data-wiki-panel='history']"),
  };

  const viewTitles: Record<WikiView, string> = {
    read: baseTitle,
    talk: `Talk:${baseTitle}`,
    source: `View source for ${baseTitle}`,
    history: `${baseTitle}: Revision history`,
  };

  let currentView: WikiView = "read";

  function closePopovers() {
    for (const el of root!.querySelectorAll<HTMLElement>(
      "[data-wiki-popover]",
    )) {
      el.hidden = true;
    }
    for (const btn of root!.querySelectorAll<HTMLButtonElement>(
      "[data-wiki-popover-trigger]",
    )) {
      btn.setAttribute("aria-expanded", "false");
    }
  }

  function setView(view: WikiView, sectionHint?: string) {
    currentView = view;
    if (heading) heading.textContent = viewTitles[view];

    for (const [key, panel] of Object.entries(views) as [
      WikiView,
      HTMLElement | null,
    ][]) {
      if (panel) panel.hidden = key !== view;
    }

    // Update namespace tabs (Article / Talk)
    const isTalk = view === "talk";
    for (const tab of root!.querySelectorAll<HTMLButtonElement>(
      "[data-wiki-ns]",
    )) {
      const active = tab.dataset.wikiNs === (isTalk ? "talk" : "article");
      tab.setAttribute("aria-selected", String(active));
      tab.classList.toggle("is-active", active);
    }

    // Update action tabs (Read / View source / View history)
    const actionKey = view === "talk" ? "read" : view;
    for (const tab of root!.querySelectorAll<HTMLButtonElement>(
      "[data-wiki-view]",
    )) {
      const active = tab.dataset.wikiView === actionKey;
      tab.setAttribute("aria-selected", String(active));
      tab.classList.toggle("is-active", active);
    }

    // Hide TOC sidebar on non-article views, like MediaWiki
    if (bodyGrid) {
      bodyGrid.dataset.view = view;
    }

    if (view === "source" && sourceTextarea && sectionHint) {
      const index = sourceTextarea.value.indexOf(`== ${sectionHint} ==`);
      const subIndex = sourceTextarea.value.indexOf(`=== ${sectionHint} ===`);
      const pos = index >= 0 ? index : subIndex;
      if (pos >= 0) {
        sourceTextarea.focus();
        sourceTextarea.setSelectionRange(pos, pos);
      }
    }

    closePopovers();
  }

  function showNotice(message: string) {
    if (!noticeBanner || !noticeText) return;
    noticeText.textContent = message;
    noticeBanner.hidden = false;
  }

  // Click handling via delegation inside the Wikipedia root
  root.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;

      const nsBtn = event.target.closest<HTMLButtonElement>("[data-wiki-ns]");
      if (nsBtn) {
        setView(nsBtn.dataset.wikiNs === "talk" ? "talk" : "read");
        return;
      }

      const viewBtn =
        event.target.closest<HTMLButtonElement>("[data-wiki-view]");
      if (viewBtn) {
        const next = viewBtn.dataset.wikiView as WikiView | undefined;
        if (next && next in views) setView(next);
        return;
      }

      const editBtn =
        event.target.closest<HTMLButtonElement>("[data-wiki-edit]");
      if (editBtn) {
        setView("source", editBtn.dataset.wikiEdit);
        heading?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      // Hide TOC button inside sidebar
      if (event.target.closest("[data-wiki-toc-hide]")) {
        if (bodyGrid) bodyGrid.dataset.tocHidden = "";
        return;
      }

      // Restore / toggle TOC button next to h1 or in header
      const tocToggle = event.target.closest<HTMLButtonElement>(
        "[data-wiki-toc-toggle]",
      );
      if (tocToggle) {
        const narrow = window.matchMedia("(max-width: 960px)").matches;
        if (narrow) {
          if (tocPopover) {
            const willOpen = tocPopover.hidden;
            closePopovers();
            tocPopover.hidden = !willOpen;
            tocToggle.setAttribute("aria-expanded", String(willOpen));
          }
        } else if (bodyGrid) {
          if ("tocHidden" in bodyGrid.dataset) {
            delete bodyGrid.dataset.tocHidden;
          } else {
            bodyGrid.dataset.tocHidden = "";
          }
        }
        return;
      }

      // Expand/collapse TOC subsections chevron
      const subToggle = event.target.closest<HTMLButtonElement>(
        "[data-wiki-toc-subtoggle]",
      );
      if (subToggle) {
        const li = subToggle.closest("li");
        const expanded = subToggle.getAttribute("aria-expanded") === "true";
        subToggle.setAttribute("aria-expanded", String(!expanded));
        li?.classList.toggle("is-collapsed", expanded);
        return;
      }

      // Generic popover triggers (Languages, Tools)
      const popoverTrigger = event.target.closest<HTMLButtonElement>(
        "[data-wiki-popover-trigger]",
      );
      if (popoverTrigger) {
        const targetName = popoverTrigger.dataset.wikiPopoverTrigger;
        const target = root.querySelector<HTMLElement>(
          `[data-wiki-popover="${targetName}"]`,
        );
        if (target) {
          const willOpen = target.hidden;
          closePopovers();
          target.hidden = !willOpen;
          popoverTrigger.setAttribute("aria-expanded", String(willOpen));
        }
        return;
      }

      // Notice dismiss
      if (event.target.closest("[data-wiki-notice-close]")) {
        if (noticeBanner) noticeBanner.hidden = true;
        return;
      }

      // Playful account/tool actions
      const actionBtn =
        event.target.closest<HTMLButtonElement>("[data-wiki-action]");
      if (actionBtn) {
        closePopovers();
        const kind = actionBtn.dataset.wikiAction;
        if (kind === "cite") {
          showNotice(
            'Wikipedia contributors. "Pete Seta production discography." Wikipedia, The Totally Real Encyclopedia. 31 Dec. 2026.',
          );
        } else if (kind === "permalink") {
          if (navigator.clipboard) {
            void navigator.clipboard
              .writeText(window.location.href)
              .catch(() => {});
          }
          showNotice("Permanent link copied to clipboard.");
        } else if (kind === "info") {
          showNotice(
            "Page information: 1 album, 2 EPs, 4 singles · Protection level: Fully protected (joke page).",
          );
        } else if (kind === "account") {
          showNotice("This doesn't actually do anything!");
        } else if (kind === "donate") {
          showNotice(
            "If you actually want to support Wikimedia, visit donate.wikimedia.org!",
          );
        } else if (kind === "source") {
          setView("source");
        }
        return;
      }

      // Clicking a TOC link inside the popover closes it and ensures Read view
      const tocLink = event.target.closest<HTMLAnchorElement>(".wiki-toc-link");
      if (tocLink) {
        if (currentView !== "read") setView("read");
        closePopovers();
      }
    },
    { signal },
  );

  // Close popovers and search dropdown on outside click or Escape
  document.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;
      if (
        !event.target.closest("[data-wiki-popover]") &&
        !event.target.closest("[data-wiki-popover-trigger]") &&
        !event.target.closest("[data-wiki-toc-toggle]")
      ) {
        closePopovers();
      }
      if (!event.target.closest("[data-wiki-search-form]") && searchResults) {
        searchResults.hidden = true;
      }
    },
    { signal },
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") {
        closePopovers();
        if (searchResults) searchResults.hidden = true;
      }
    },
    { signal },
  );

  // Scroll-spy for sticky TOC
  const tocLinks = Array.from(
    root.querySelectorAll<HTMLAnchorElement>("[data-wiki-toc-link]"),
  );
  const sectionIds = [
    "discography",
    "albums",
    "eps",
    "singles",
    "songs",
    "commercial-availability",
    "notes",
    "references",
    "external-links",
  ];
  const sections = sectionIds
    .map((id) => root.querySelector<HTMLElement>(`#${id}`))
    .filter((el): el is HTMLElement => el !== null);

  function setActiveToc(id: string) {
    for (const link of tocLinks) {
      const active = link.dataset.wikiTocLink === id;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }

  function updateActiveFromScroll() {
    if (currentView !== "read") return;
    let activeId = "top";
    const threshold = 140;
    for (const el of sections) {
      if (el.getBoundingClientRect().top <= threshold) {
        activeId = el.id;
      }
    }
    setActiveToc(activeId);
  }

  window.addEventListener("scroll", updateActiveFromScroll, {
    passive: true,
    signal,
  });
  updateActiveFromScroll();

  // In-page search index (sections + songs)
  const searchItems: SearchItem[] = [
    {
      label: "Pete Seta production discography",
      detail: "Lead & infobox",
      targetId: "firstHeading",
    },
    { label: "Discography", detail: "Section", targetId: "discography" },
    { label: "Albums", detail: "Discography subsection", targetId: "albums" },
    { label: "EPs", detail: "Discography subsection", targetId: "eps" },
    { label: "Singles", detail: "Discography subsection", targetId: "singles" },
    { label: "Songs and credits", detail: "Section", targetId: "songs" },
    {
      label: "Commercial availability",
      detail: "Section",
      targetId: "commercial-availability",
    },
    { label: "Notes", detail: "Section", targetId: "notes" },
    { label: "References", detail: "Section", targetId: "references" },
    { label: "External links", detail: "Section", targetId: "external-links" },
    ...Array.from(root.querySelectorAll<HTMLElement>("tr[data-wiki-song]")).map(
      (row) => {
        const [songTitle = "", releaseTitle = ""] = (
          row.dataset.wikiSong ?? ""
        ).split(" — ");
        return {
          label: songTitle,
          detail: releaseTitle ? `Track on ${releaseTitle}` : "Track",
          targetId: row.id,
        };
      },
    ),
  ];

  function jumpToTarget(targetId: string) {
    if (currentView !== "read") setView("read");
    if (searchResults) searchResults.hidden = true;
    const target = root!.querySelector<HTMLElement>(`#${CSS.escape(targetId)}`);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    if (target.tagName === "TR") {
      target.classList.remove("wiki-flash");
      void target.offsetWidth;
      target.classList.add("wiki-flash");
      window.setTimeout(() => target.classList.remove("wiki-flash"), 1600);
    }
  }

  function renderSearch(query: string) {
    if (!searchResults || !searchList) return;
    const q = query.trim().toLowerCase();
    if (!q) {
      searchResults.hidden = true;
      searchList.replaceChildren();
      return;
    }

    const matches = searchItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.detail.toLowerCase().includes(q),
      )
      .slice(0, 7);

    searchList.replaceChildren();
    if (matches.length === 0) {
      const empty = document.createElement("li");
      empty.className = "wiki-search-empty";
      empty.textContent = `No results for "${query.trim()}" in this article.`;
      searchList.append(empty);
    } else {
      for (const item of matches) {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "wiki-search-option";
        const title = document.createElement("span");
        title.className = "wiki-search-title";
        title.textContent = item.label;
        const detail = document.createElement("span");
        detail.className = "wiki-search-detail";
        detail.textContent = item.detail;
        btn.append(title, detail);
        btn.addEventListener("click", () => jumpToTarget(item.targetId), {
          signal,
        });
        li.append(btn);
        searchList.append(li);
      }
    }
    searchResults.hidden = false;
  }

  searchInput?.addEventListener(
    "input",
    () => renderSearch(searchInput.value),
    { signal },
  );
  searchInput?.addEventListener(
    "focus",
    () => {
      if (searchInput.value.trim()) renderSearch(searchInput.value);
    },
    { signal },
  );
  searchForm?.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      if (!searchInput) return;
      const q = searchInput.value.trim().toLowerCase();
      if (!q) return;
      const first = searchItems.find(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.detail.toLowerCase().includes(q),
      );
      if (first) jumpToTarget(first.targetId);
      else renderSearch(searchInput.value);
    },
    { signal },
  );

  // Suppress unused variable warning for tocSidebar if needed
  void tocSidebar;

  cleanup = () => ac.abort();
}

document.addEventListener("astro:page-load", mountWiki);
document.addEventListener("astro:before-swap", () => {
  cleanup?.();
  cleanup = null;
});
