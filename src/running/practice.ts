// The practice night: one short trip where the game stops, points at one thing, and waits for it to
// be done. Everyone plays it before their first story, and it can be played again from the title.
import { inLane } from "./core/sea.ts";
import { carefulSignal } from "./core/voyage.ts";
import type { Game } from "./game.ts";

/** A button or panel, brought into view if its panel has scrolled it away. */
const of = (id: string) => (): DOMRect | null => {
  const e = document.getElementById(id);
  if (!e) return null;
  const box = e.getBoundingClientRect();
  if (box.bottom <= innerHeight && box.top >= 0) return box;
  e.scrollIntoView({ block: "nearest" });
  return e.getBoundingClientRect();
};

export async function practice(game: Game, done: () => void, skip: (() => void) | null): Promise<void> {
  const { chart, pointer } = game;
  /** Ends this lesson quietly if the player has gone back to the title. */
  const mine = game.startPractice();
  const until = (ready: () => boolean): Promise<void> => game.until(() => mine() && ready());
  const act = async (step: { title?: string; text: string; at: () => DOMRect | null }, ready: () => boolean): Promise<void> => {
    void pointer.show({ ...step, act: true });
    await until(ready);
    pointer.hide();
  };
  const map = (): DOMRect => chart.mapArea();
  const ship = (): DOMRect => game.view.shipArea();

  await pointer.show({ title: "This is your chart", text: "You start in Aster, on the left. Load from the buyer, then get into Belmar, on the right. The red line is the way your ship will sail.", at: map, ...(skip ? { skip: { text: "I’ve played before", does: skip } } : {}) });
  await pointer.show({ title: "Satellites take photos", text: "These are the moments a satellite passes over. Red means it sees you. Two photos in one night, and you’re caught.", at: of("chips") });
  await pointer.show({ title: "Two places to hide", text: "Under a blue cloud, no satellite can see you. In the green lane with your signal on, you look like any other ship.", at: map });
  chart.askForBend();
  await act({ title: "Bend the line", text: "Pull this ring down into the green lane, to the circle.", at: () => chart.goalArea() }, () => chart.bentInto((p) => inLane(game.trip.v.sea, p)));
  chart.goal = null;
  await act({ title: "Ask the mate", text: "Good. Every bend changes when you’re where. Press Hint, and the mate will finish this one.", at: of("hint") }, () => chart.clean && !chart.thinking);
  await pointer.show({ title: "All green", text: "Now each satellite passes while you’re hidden. That’s the whole puzzle: be in the right place at the right time.", at: of("chips") });
  await act({ title: "Rehearse it", text: "Preview shows the night on the chart, and where everyone will be. Nothing real happens yet.", at: of("go") }, () => chart.previewing);
  await until(() => !chart.previewing);
  await act({ title: "Now do it for real", text: "That was only the rehearsal. Press Set sail, and you’ll watch your ship do it.", at: of("sail") }, () => game.mode === "sea");

  game.hold = true;
  await pointer.show({ title: "The real night", text: "Your ship follows the line by itself. Your job is the signal: on inside the lane, off outside it.", at: ship });
  const told = new Set<string>();
  /** Stops the night to say one thing, once. */
  const say = async (id: string, step: { title: string; text: string; at?: () => DOMRect | null }): Promise<void> => {
    if (told.has(id)) return;
    told.add(id);
    game.hold = true;
    await pointer.show(step);
    game.hold = false;
  };
  game.hold = false;
  while (mine() && game.mode === "sea") {
    const { v } = game.trip;
    const wrong = (): boolean => v.signal !== carefulSignal(v) && !v.ghost;
    await until(() => game.mode !== "sea" || wrong() || (game.trip.cloudsUsed > 0 && !told.has("cloud")) || (v.loaded > 1 && !told.has("buyer")) || (v.stopsDone > 0 && v.loaded === 0 && !told.has("orders") && !v.signal));
    if (game.mode !== "sea") break;
    if (wrong()) {
      const off = v.signal;
      const first = !told.has(off ? "off" : "on");
      told.add(off ? "off" : "on");
      game.hold = true;
      await act(
        off
          ? { title: "Turn your signal off", text: first ? "You’re leaving the lane. Out here, a ship with its signal on is a ship they can find. Press it to vanish." : "Leaving the lane again: signal off.", at: of("sig") }
          : { title: "Turn your signal on", text: first ? "You’re back in the lane, where a ship without a signal looks strange. Press it again." : "Back in the lane: signal on.", at: of("sig") },
        () => !wrong(),
      );
      game.hold = false;
    } else if (v.loaded > 1 && !told.has("buyer")) await say("buyer", { title: "The buyer", text: "You’re loading. It takes five seconds, and only works with your signal off.", at: ship });
    else if (game.trip.cloudsUsed > 0 && !told.has("cloud")) await say("cloud", { title: "It missed you", text: "A satellite just passed over, and all it saw was cloud.", at: ship });
    else await say("orders", { title: "If things go wrong", text: "When a patrol spots you, time slows down and you choose what to do. You can also press Orders yourself, to redraw your line on the way.", at: of("ask") });
  }
  if (!mine()) return;
  game.endPractice(done);
}
