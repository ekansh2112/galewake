// The teacher's finger: darkens the screen except for one thing, says a sentence about it, and waits.
export interface Step {
  title?: string;
  text: string;
  /** What to light up. Without it the words stand in the middle. */
  at?: () => DOMRect | null;
  /** The thing itself must be used: taps go through to it, and there is no button. */
  act?: boolean;
  button?: string;
  /** A quiet way out, such as "I've played before". */
  skip?: { text: string; does(): void };
}

export class Pointer {
  private step: Step | null = null;
  private readonly veil = document.getElementById("veil")!;
  private readonly ring = document.getElementById("ring")!;
  private readonly bubble = document.getElementById("bubble")!;

  get open(): boolean {
    return this.step !== null;
  }
  /** Shows a step. For a step with a button, resolves when it is pressed. */
  show(step: Step): Promise<void> {
    this.step = step;
    this.bubble.innerHTML = `${step.title ? `<b>${step.title}</b>` : ""}<span>${step.text}</span>${step.act ? "" : `<button class="go" id="bubbleGo">${step.button ?? "Next"}</button>`}${step.skip ? `<button id="bubbleSkip">${step.skip.text}</button>` : ""}`;
    this.veil.hidden = this.bubble.hidden = false;
    this.place();
    const skip = document.getElementById("bubbleSkip");
    if (skip) skip.onclick = () => step.skip!.does();
    return new Promise((done) => {
      const go = document.getElementById("bubbleGo");
      if (go) go.onclick = () => {
        this.hide();
        done();
      };
    });
  }
  hide(): void {
    this.step = null;
    this.veil.hidden = this.ring.hidden = this.bubble.hidden = true;
  }
  /** Keeps up with things that move. Called every frame. */
  place(): void {
    if (!this.step) return;
    const all = this.veil.parentElement!.getBoundingClientRect();
    const found = this.step.at?.() ?? null;
    const box = this.bubble.style;
    const [W, H] = [all.width, all.height];
    this.ring.hidden = !found;
    if (!found) {
      this.veil.style.clipPath = "none";
      Object.assign(box, { left: "", right: "", width: "" });
      box.top = `${Math.max(8, (H - this.bubble.offsetHeight) / 2)}px`;
      return;
    }
    const pad = 6;
    const a = Math.max(2, found.left - all.left - pad);
    const b = Math.max(2, found.top - all.top - pad);
    const c = Math.min(W - 2, found.right - all.left + pad);
    const d = Math.min(H - 2, found.bottom - all.top + pad);
    // A hole in the veil: what shows through can also be touched, unless this step is only to read
    this.veil.style.clipPath = `polygon(evenodd, 0 0, ${W}px 0, ${W}px ${H}px, 0 ${H}px, 0 0, ${a}px ${b}px, ${c}px ${b}px, ${c}px ${d}px, ${a}px ${d}px, ${a}px ${b}px)`;
    Object.assign(this.ring.style, { left: `${a}px`, top: `${b}px`, width: `${c - a}px`, height: `${d - b}px` });
    this.ring.style.pointerEvents = this.step.act ? "none" : "auto";
    // On a wide screen the words go beside the thing
    const wide = W < 860 ? 280 : 320;
    const side = W >= 700 ? (c + wide + 20 < W ? c + 12 : a - wide - 20 > 0 ? a - wide - 12 : null) : null;
    Object.assign(box, side === null ? { left: "", right: "", width: "" } : { left: `${side}px`, right: "auto", width: `${wide}px` });
    const tall = this.bubble.offsetHeight + 14;
    if (side !== null) {
      box.top = `${Math.min(Math.max(8, (b + d - tall) / 2), Math.max(8, H - tall))}px`;
      return;
    }
    // Below it if there's room, else above, else over the far end of it
    box.top = `${d + tall < H ? d + 12 : b - tall > 0 ? b - tall : Math.max(8, H - tall - 8)}px`;
  }
}
