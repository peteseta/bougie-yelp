/*
 * Song previews. The row that is playing fills from left to right, and its
 * length counts up.
 */
const audio = new Audio();
let playing: { row: HTMLTableRowElement; length: string } | null = null;
let raf = 0;

const lengthCell = (row: HTMLTableRowElement) =>
  row.querySelector<HTMLTableCellElement>("[data-length]")!;

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function setPressed(row: HTMLTableRowElement, pressed: boolean) {
  row
    .querySelector("[data-preview-button]")
    ?.setAttribute("aria-pressed", String(pressed));
}

function paint() {
  raf = 0;
  if (!playing) return;
  const { row } = playing;
  const played = audio.duration ? audio.currentTime / audio.duration : 0;
  row.style.setProperty("--played", `${played * row.offsetWidth}px`);
  lengthCell(row).textContent = formatTime(audio.currentTime);
  if (!audio.paused) raf = requestAnimationFrame(paint);
}

function stop() {
  audio.pause();
  cancelAnimationFrame(raf);
  if (!playing) return;
  const { row, length } = playing;
  playing = null;
  row.removeAttribute("data-playing");
  row.style.removeProperty("--played");
  lengthCell(row).textContent = length;
  setPressed(row, false);
}

async function play(row: HTMLTableRowElement) {
  playing = { row, length: lengthCell(row).textContent ?? "" };
  for (const cell of row.cells)
    cell.style.setProperty("--left", `${cell.offsetLeft}px`);
  row.setAttribute("data-playing", "");
  setPressed(row, true);
  audio.src = row.dataset.preview!;
  try {
    await audio.play();
    paint();
  } catch {
    // The clip couldn't load, or another one was chosen first.
    if (playing?.row === row) stop();
  }
}

audio.addEventListener("ended", stop);
document.addEventListener("astro:before-swap", stop);
document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const row = event.target
    .closest("[data-preview-button]")
    ?.closest<HTMLTableRowElement>("tr[data-preview]");
  if (!row) return;
  const same = row === playing?.row;
  stop();
  if (!same) void play(row);
});
