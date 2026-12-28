import type { TabId } from "../types/comex";

class UiStore {
  tab = $state<TabId>("buy");
  notice = $state("");
  comexPopUpEvent = $state(false);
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
