// Gets a guide step onto the screen and works out where its light, arrow and card go.
import type { TabId } from "../types/comex";
import type { TourStep } from "./tours";

const mark = (name: string) => `[data-tour="${name}"]`;

function showing(names: string[]): HTMLElement | null {
  for (const name of names) {
    const el = document.querySelector<HTMLElement>(mark(name));
    if (el && el.getClientRects().length) return el;
  }
  return null;
}

// A window slides up as it opens; measuring mid-slide would light the wrong place.
async function settle(el: HTMLElement | null) {
  const sheet = el?.closest(".modal-sheet");
  if (sheet) await Promise.all(sheet.getAnimations().map((a) => a.finished.catch(() => null)));
  return el;
}

// Screens load on demand, so a button can take a moment to appear.
async function waitFor(names: string[], ms: number): Promise<HTMLElement | null> {
  const until = Date.now() + ms;
  for (;;) {
    const el = showing(names);
    if (el || Date.now() >= until) return el;
    await new Promise((done) => setTimeout(done, 80));
  }
}

/** Closes any open window that doesn't hold what comes next. */
export function closeWindows(keep: string[] = []) {
  document.querySelectorAll<HTMLElement>(mark("close")).forEach((button) => {
    const sheet = button.closest(".modal-sheet");
    if (!keep.some((name) => sheet?.querySelector(mark(name)))) button.click();
  });
}

/** `alive` turns false once the guide is closed or moved on, so nothing more gets tapped. */
export async function reveal(step: TourStep, app: { tab: () => string; go: (tab: TabId) => void; alive: () => boolean }) {
  const moving = Boolean(step.screen && app.tab() !== step.screen);
  const patience = moving ? 3000 : 700;
  closeWindows(step.find);
  if (step.screen && moving) app.go(step.screen);
  if (!step.open) return settle(await waitFor(step.find, patience));
  let el = showing(step.find);
  for (const name of step.open) {
    if (el) break;
    const button = await waitFor([name], patience);
    if (!app.alive()) return null;
    button?.click();
    el = await waitFor(step.find, 700);
  }
  return settle(el);
}

export function bringIntoView(el: HTMLElement) {
  if (el.closest(".dock-wrap")) return; // the bottom bar never scrolls
  el.scrollIntoView({ block: el.offsetHeight > window.innerHeight * 0.4 ? "start" : "center", behavior: "instant" });
}

export interface Spot {
  top: number;
  left: number;
  width: number;
  height: number;
  /** The card moves to the top when the button is low on the screen. */
  cardOnTop: boolean;
  arrow: { top: number; left: number } | null;
}

const ARROW = 34;

export function placeSpot(r: { top: number; left: number; width: number; height: number }, vw: number, vh: number, card: number): Spot {
  const top = Math.max(4, r.top - 6);
  const left = Math.max(4, r.left - 6);
  const height = Math.max(0, Math.min(r.height + 12, vh * 0.5, vh - top - 4));
  const width = Math.max(0, Math.min(r.width + 12, vw - left - 4));
  const cardOnTop = top + height / 2 > vh * 0.55;
  const taken = card + 28;
  const room = cardOnTop ? top - taken : vh - taken - (top + height);
  const arrow = room < ARROW ? null : {
    top: cardOnTop ? top - ARROW : top + height + 2,
    left: Math.min(Math.max(left + width / 2 - 14, 4), vw - 32)
  };
  return { top, left, width, height, cardOnTop, arrow };
}
