export interface EmoteDef {
  key: "1" | "2" | "3";
  id: "ahoy" | "follow" | "attack";
  label: string;
  text: string;
}

export const EMOTES: EmoteDef[] = [
  { key: "1", id: "ahoy", label: "Ahoy!", text: "Ahoy!" },
  { key: "2", id: "follow", label: "Follow!", text: "Follow!" },
  { key: "3", id: "attack", label: "Attack!", text: "Attack!" },
];

export function emoteByKey(key: string): EmoteDef | null {
  return EMOTES.find((emote) => emote.key === key) ?? null;
}

export function emoteByText(text: string): EmoteDef | null {
  const clean = text.trim().toLowerCase();
  return EMOTES.find((emote) => emote.text.toLowerCase() === clean || emote.id === clean) ?? null;
}

export function displayHandle(handle: string): string {
  const clean = (handle || "sailor").trim();
  return clean.startsWith("@") ? clean : `@${clean}`;
}
