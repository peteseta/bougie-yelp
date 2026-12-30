import { Menu } from "./menu";

let menu: Menu | null = null;

/** Starts the menu, or tells it about a new page if it's already running. */
function sync() {
  const nav = document.querySelector<HTMLElement>("[data-menu]");
  if (menu && menu.nav !== nav) {
    menu.dispose();
    menu = null;
  }
  if (!nav) return;
  if (!menu) menu = new Menu(nav);
  // The text waits for the heading to move into place.
  else if (menu.route())
    document.querySelector("main")?.classList.add("arriving");
}

document.addEventListener("astro:after-swap", sync);
document.addEventListener("theme:change", () => menu?.refreshPalette());
sync();
