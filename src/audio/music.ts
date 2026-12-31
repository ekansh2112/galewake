// Galewake's songs, written as short phrases of scale degrees over chord progressions and
// expanded into eighth-note steps. Pitched voices only use warm sine and triangle waves;
// drums are synthesized separately by the sound engine.

export interface NoteEvent {
  t: number;
  n: number;
  /** Seconds. */
  d: number;
  ch: "sine" | "tri";
  vol?: number;
  /** Lowest music intensity (0 calm, 1 wanted, 2 chase) at which this note plays. */
  layer?: number;
  /** Sent to the echo as well, for the lead line. */
  echo?: boolean;
}

export type DrumKind = "kick" | "snare" | "hat";

export interface DrumHit {
  kind: DrumKind;
  vol: number;
  layer: number;
}

export interface Song {
  bpm: number;
  /** MIDI note of degree 1 in the melody's octave. */
  root: number;
  mode: readonly number[];
  /** Phrases of 4 bars, 8 eighth-note tokens per bar: a degree (1-7, ' up an octave, , down), . hold, - rest. */
  phrases: Record<string, string>;
  /** One chord degree per bar for each phrase. */
  chords: Record<string, readonly number[]>;
  form: string;
  lead: "sine" | "tri";
  bass: "pulse" | "walk" | "drone" | "gallop" | "bounce";
  arp: "up" | "updown" | "broken" | "none";
  drums: "straight" | "march" | "gallop" | "battle" | "sparse";
  /** Delays every second eighth by this fraction of a step. */
  swing?: number;
}

export interface Composition {
  bpm: number;
  stepSec: number;
  swing: number;
  steps: NoteEvent[][];
  drums: DrumHit[][];
}

const IONIAN = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11];

export const SONGS: Record<string, Song> = {
  title: {
    bpm: 96, root: 72, mode: IONIAN, lead: "tri", bass: "walk", arp: "broken", drums: "sparse", form: "AABA",
    phrases: {
      A: "5 . 3 5 1' . 7 6 | 5 . . 3 4 . 3 2 | 3 . 4 5 6 . 5 4 | 5 . . . 2 . . .",
      B: "6 . 1' . 7 6 5 . | 4 . 6 . 5 4 3 . | 3 . 5 . 1' . 7 6 | 5 . . . 7, . 2 .",
    },
    chords: { A: [1, 6, 4, 5], B: [6, 4, 1, 5] },
  },
  sea: {
    bpm: 108, root: 74, mode: DORIAN, lead: "tri", bass: "gallop", arp: "updown", drums: "gallop", form: "AABA", swing: 0.18,
    phrases: {
      A: "1 . 1 2 3 . 5 . | 4 . 3 . 2 . 7, . | 1 . 1 2 3 . 5 . | 6 5 4 3 1 . . .",
      B: "5 . 5 6 5 4 3 . | 4 . 4 5 4 3 2 . | 3 . 5 . 6 . 7 . | 5 . . . 5, . . .",
    },
    chords: { A: [1, 7, 1, 4], B: [3, 7, 4, 5] },
  },
  "island:lantern-quay": {
    bpm: 104, root: 67, mode: IONIAN, lead: "tri", bass: "bounce", arp: "up", drums: "straight", form: "AABA", swing: 0.12,
    phrases: {
      A: "1 3 5 3 1' . 5 . | 6 . 5 . 4 3 2 . | 1 3 5 3 1' . 6 . | 5 . 4 2 1 . . .",
      B: "4 . 6 . 1' . 6 . | 5 . 3 . 1 . 3 . | 2 . 4 . 6 . 5 4 | 3 . 2 . 5, . . .",
    },
    chords: { A: [1, 4, 1, 5], B: [4, 1, 2, 5] },
  },
  "island:cinder-shoals": {
    bpm: 112, root: 64, mode: PHRYGIAN, lead: "tri", bass: "drone", arp: "broken", drums: "battle", form: "AABA",
    phrases: {
      A: "1 . . 2 1 . 7, . | 1 . . 2 3 . 2 . | 1 . . 2 1 . 6, . | 7, . 1 . 2 . . .",
      B: "5 . 4 . 3 . 2 . | 3 . 2 . 1 . 2 . | 5 . 6 . 5 4 3 . | 2 . . . 1 . . .",
    },
    chords: { A: [1, 2, 1, 7], B: [6, 7, 6, 2] },
  },
  "island:bellmarket": {
    bpm: 100, root: 65, mode: IONIAN, lead: "sine", bass: "walk", arp: "updown", drums: "straight", form: "AABA",
    phrases: {
      A: "5 . 1' . 7 . 5 . | 6 . 5 . 3 . . . | 4 . 6 . 5 . 3 . | 2 . . . 5, . . .",
      B: "1' . 7 . 6 . 5 . | 4 . 3 . 2 . 3 . | 4 . 5 . 6 . 7 . | 1' . . . . . . .",
    },
    chords: { A: [1, 5, 4, 5], B: [4, 1, 2, 1] },
  },
  "island:glassreef": {
    bpm: 88, root: 69, mode: LYDIAN, lead: "sine", bass: "drone", arp: "updown", drums: "sparse", form: "AABA",
    phrases: {
      A: "5 . . 3 . . 2 . | 3 . . . . . 1 . | 4 . . 3 . . 2 . | 3 . . . . . . .",
      B: "6 . . 5 . . 4 . | 5 . . . 3 . . . | 2 . . 3 . . 4 . | 5 . . . . . . .",
    },
    chords: { A: [1, 2, 1, 2], B: [6, 5, 2, 1] },
  },
  "island:mirelight-mangrove": {
    bpm: 84, root: 69, mode: AEOLIAN, lead: "tri", bass: "walk", arp: "broken", drums: "sparse", form: "AABA", swing: 0.2,
    phrases: {
      A: "1 . . 3 . . 2 1 | 7, . . . 5, . . . | 1 . . 3 . . 4 3 | 2 . . . . . . .",
      B: "3 . . 4 . . 5 . | 6 . . 5 . . 3 . | 4 . . 3 . . 2 . | 1 . . . . . . .",
    },
    chords: { A: [1, 7, 6, 5], B: [3, 6, 4, 1] },
  },
  "island:iron-spire": {
    bpm: 116, root: 72, mode: AEOLIAN, lead: "tri", bass: "pulse", arp: "up", drums: "march", form: "AABA",
    phrases: {
      A: "1 . 1 . 5 . . 4 | 3 . 2 . 1 . . . | 1 . 1 . 6 . . 5 | 4 . 3 . 2 . . .",
      B: "3 . 3 . 4 . 5 . | 6 . 5 . 4 . 3 . | 2 . 2 . 3 . 4 . | 5 . . . 5, . . .",
    },
    chords: { A: [1, 1, 6, 7], B: [3, 6, 7, 5] },
  },
  boss: {
    bpm: 138, root: 69, mode: HARMONIC_MINOR, lead: "tri", bass: "pulse", arp: "up", drums: "battle", form: "AABA",
    phrases: {
      A: "1 . 3 . 2 1 7, . | 1 . 5 . 4 . 3 . | 6 . 5 . 4 3 2 . | 7, . . . 5, . 7, .",
      B: "5 . 6 . 5 . 3 . | 4 . 5 . 4 . 2 . | 3 . 4 . 3 . 1 . | 7, . 1 . 2 . 7, .",
    },
    chords: { A: [1, 1, 6, 5], B: [6, 4, 1, 5] },
  },
};

/** The song for a track; islands each get their own. */
export function songKey(track: string, variant?: string): string {
  if (track === "island" && variant && SONGS[`island:${variant}`]) return `island:${variant}`;
  if (track === "island") return "island:lantern-quay";
  return track;
}

const DRUMS: Record<Song["drums"], { kick: string; snare: string; hat: string; calm: DrumKind[] }> = {
  straight: { kick: "x...x...", snare: "..x...x.", hat: "o.o.o.o.", calm: [] },
  march: { kick: "x...x...", snare: "..x.o.xo", hat: "o.o.o.o.", calm: [] },
  gallop: { kick: "x..x..x.", snare: "....x...", hat: ".oo.oo.o", calm: [] },
  battle: { kick: "x.x.x.x.", snare: "..x...x.", hat: "oooooooo", calm: ["kick", "snare"] },
  sparse: { kick: "x.......", snare: "......o.", hat: "..o...o.", calm: [] },
};

function pitch(song: Song, degree: number, octave: number): number {
  const d = degree - 1;
  const wrapped = ((d % 7) + 7) % 7;
  const extra = Math.floor(d / 7);
  return song.root + song.mode[wrapped]! + 12 * (octave + extra);
}

function parsePhrase(text: string): string[] {
  return text.split(/\s+/).filter((t) => t && t !== "|");
}

/** Chord tones (as degrees) of the diatonic triad on a degree. */
function triad(degree: number): number[] {
  return [degree, degree + 2, degree + 4];
}

export function compose(song: Song): Composition {
  const stepSec = 60 / song.bpm / 2;
  const steps: NoteEvent[][] = [];
  const drums: DrumHit[][] = [];
  const kit = DRUMS[song.drums];
  let t = 0;
  for (const section of song.form) {
    const tokens = parsePhrase(song.phrases[section] ?? "");
    const chords = song.chords[section] ?? [1, 1, 1, 1];
    for (let bar = 0; bar < 4; bar += 1) {
      const chord = chords[bar] ?? 1;
      const tones = triad(chord);
      for (let s = 0; s < 8; s += 1) {
        const events: NoteEvent[] = [];
        // Lead: a degree token plays until the next token that is not a hold.
        const tok = tokens[bar * 8 + s] ?? "-";
        if (tok !== "." && tok !== "-") {
          let len = 1;
          while (tokens[bar * 8 + s + len] === "." && s + len < 8) len += 1;
          const octave = (tok.match(/'/g)?.length ?? 0) - (tok.match(/,/g)?.length ?? 0);
          events.push({ t, n: pitch(song, Number.parseInt(tok, 10), octave), d: len * stepSec * 0.92, ch: song.lead, vol: 0.12, echo: true });
        }
        // Bass, two octaves under the melody.
        const root = pitch(song, chord, -2);
        const fifth = pitch(song, chord + 4, -2);
        const bassAt: Record<Song["bass"], Array<[number, number, number]>> = {
          pulse: [[0, root, 1], [1, root, 1], [2, root, 1], [3, root, 1], [4, root, 1], [5, root, 1], [6, fifth, 1], [7, root, 1]],
          walk: [[0, root, 2], [2, fifth, 2], [4, root + 12, 2], [6, fifth, 2]],
          drone: [[0, root, 8]],
          gallop: [[0, root, 2], [3, root, 1], [4, fifth, 2], [6, root, 1]],
          bounce: [[0, root, 1], [2, fifth, 1], [4, root, 1], [6, fifth, 1]],
        };
        for (const [at, n, len] of bassAt[song.bass]) {
          if (at === s) events.push({ t, n, d: len * stepSec * 0.85, ch: "sine", vol: song.bass === "drone" ? 0.1 : 0.12 });
        }
        // Pad: the chord held softly under each bar.
        if (s === 0) {
          for (const deg of tones) events.push({ t, n: pitch(song, deg, -1), d: 8 * stepSec * 0.95, ch: "sine", vol: 0.026 });
        }
        // Arpeggio: chord tones in eighths, joins in once the captain is wanted.
        if (song.arp !== "none") {
          const order: Record<Exclude<Song["arp"], "none">, number[]> = {
            up: [0, 1, 2, 3, 0, 1, 2, 3],
            updown: [0, 1, 2, 3, 2, 1, 0, 1],
            broken: [0, 2, 1, 3, 0, 2, 1, 2],
          };
          const i = order[song.arp][s]!;
          const n = i === 3 ? pitch(song, tones[0]!, 1) : pitch(song, tones[i]!, 0);
          events.push({ t, n, d: stepSec * 0.7, ch: "tri", vol: 0.045, layer: 1 });
        }
        steps.push(events);
        // Drums: hats when wanted, the full kit in a chase (some songs keep kick and snare always).
        const hits: DrumHit[] = [];
        for (const kind of ["kick", "snare", "hat"] as const) {
          const mark = kit[kind][s];
          if (mark !== "x" && mark !== "o") continue;
          const layer = kit.calm.includes(kind) ? 0 : kind === "hat" ? 1 : 2;
          hits.push({ kind, vol: mark === "x" ? 1 : 0.55, layer });
        }
        drums.push(hits);
        t += 1;
      }
    }
  }
  return { bpm: song.bpm, stepSec, swing: song.swing ?? 0, steps, drums };
}
