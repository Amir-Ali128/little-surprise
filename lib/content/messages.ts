import type { MessageDb } from "./types";

export interface ResolvedMessage {
  key: string;
  text: string;
  /** Turkish meaning for Persian messages */
  meaning?: string;
  lang: "tr" | "fa";
}

/** Look up an original message by its recommender key ("tr:12" / "fa:5"). Texts are never altered. */
export function messageByKey(db: MessageDb, key: string): ResolvedMessage | null {
  const [lang, idStr] = key.split(":");
  const id = Number(idStr);
  if (lang === "tr") {
    const m = db.turkish.find((x) => x.id === id);
    return m ? { key, text: m.text, lang: "tr" } : null;
  }
  if (lang === "fa") {
    const m = db.farsi.find((x) => x.id === id);
    return m ? { key, text: m.text, meaning: m.meaning, lang: "fa" } : null;
  }
  return null;
}

export function allKeys(db: MessageDb): string[] {
  return [...db.turkish.map((m) => `tr:${m.id}`), ...db.farsi.map((m) => `fa:${m.id}`)];
}
