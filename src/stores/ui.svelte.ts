import type { TabId } from "../types/comex";
import type { HelpId } from "../lib/help";
import type { TourId } from "../lib/tours";

export type TextSize = "small" | "normal" | "large";
// The screens are sized in rem, so changing the page's base size scales them all.
const TEXT_SCALE: Record<TextSize, string> = { small: "93.75%", normal: "100%", large: "115%" };

class UiStore {
  tab = $state<TabId>("buy");
  notice = $state("");
  comexPopUpEvent = $state(false);
  helpOpen = $state(false);
  /** Which guide Help shows; null follows the screen being looked at. */
  helpTopic = $state<HelpId | null>(null);
  guideOpen = $state(false);
  /** The small "how it works" card a new visitor gets until it is closed. */
  introOpen = $state(false);
  /** Which picture guide is running. */
  tour = $state<TourId>("welcome");
  textSize = $state<TextSize>("normal");
  private navigate: ((tab: TabId) => void) | null = null;

  /** Registers SvelteKit's goto() bridge without coupling this store (or Node tests) to $app/navigation. */
  setNavigator(fn: ((tab: TabId) => void) | null) {
    this.navigate = fn;
  }

  /** Show a screen and give it its own address, so Back and shared links work. */
  go(tab: TabId) {
    this.tab = tab;
    if (this.navigate) {
      this.navigate(tab);
      return;
    }
    if (typeof window !== "undefined" && window.location.hash !== "#/" + tab) window.location.hash = "#/" + tab;
  }
  /** Text size, and whether this phone is new here. */
  loadPrefs() {
    try {
      const size = localStorage.getItem("cmx_text_size");
      if (size === "small" || size === "large") this.setTextSize(size);
      this.introOpen = !localStorage.getItem("cmx_guide_seen");
    } catch {}
  }
  setTextSize(size: TextSize) {
    this.textSize = size;
    document.documentElement.style.fontSize = TEXT_SCALE[size];
    try { localStorage.setItem("cmx_text_size", size); } catch {}
  }
  closeHelp() {
    this.helpOpen = false;
    this.helpTopic = null;
  }
  startTour(id: TourId) {
    this.closeHelp();
    this.tour = id;
    this.guideOpen = true;
  }
  closeGuide() {
    this.guideOpen = false;
    this.closeIntro();
  }
  closeIntro() {
    this.introOpen = false;
    try { localStorage.setItem("cmx_guide_seen", "1"); } catch {}
  }
  notify(msg: string) {
    this.notice = msg;
    setTimeout(() => { if (this.notice === msg) this.notice = ""; }, 5000);
  }
  togglePopUpEvent() {
    this.comexPopUpEvent = !this.comexPopUpEvent;
    this.notify(
      this.comexPopUpEvent ? "Pop-Up Event launched in Shop!" : "Pop-Up Event closed."
    );
  }
}
export const ui = new UiStore();
