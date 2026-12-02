import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import messages from "@/data/messages.json";
import type { MessageDb } from "@/lib/content/types";
import { JSON_INSTRUCTION, SYSTEM_PROMPT, USER_PROMPT } from "./prompt";
import { validateNote, type Note } from "./validate";

/**
 * "Bu an için" note service.
 *
 * Privacy: the request to the AI provider contains only the fixed V2 prompt and,
 * for duplicate prevention, the notes this session already received. No visitor-entered
 * text is ever sent (there is no such input on this route).
 *
 * Cost control: per-session cooldown (12 s, V2 parity), per-session cap, process-wide
 * daily cap, small max_tokens, and an offline fallback from data/messages.json.
 */
const DB = messages as MessageDb;
export const MESSAGE_COOLDOWN_SECONDS = 12;
const SESSION_API_CAP = Number(process.env.NOTE_SESSION_API_CAP ?? 12);
const DAILY_API_CAP = Number(process.env.NOTE_DAILY_API_CAP ?? 150);
const MODEL = process.env.MODEL_NAME?.trim() || "claude-sonnet-4-6";
const MAX_SESSIONS = 2000;

interface SessionState {
  lastAt: number;
  apiCalls: number;
  seen: Set<string>;
  history: string[];
  touchedAt: number;
}

const sessions = new Map<string, SessionState>();
let day = new Date().toISOString().slice(0, 10);
let dailyApiCalls = 0;

function stateFor(sid: string, now: number): SessionState {
  let s = sessions.get(sid);
  if (!s) {
    if (sessions.size >= MAX_SESSIONS) {
      const oldest = [...sessions.entries()].sort((a, b) => a[1].touchedAt - b[1].touchedAt).slice(0, 200);
      for (const [k] of oldest) sessions.delete(k);
    }
    s = { lastAt: 0, apiCalls: 0, seen: new Set(), history: [], touchedAt: now };
    sessions.set(sid, s);
  }
  s.touchedAt = now;
  return s;
}

const noteKey = (n: Pick<Note, "tr" | "fa">) => `${n.tr.trim().toLowerCase()}|${n.fa.trim()}`;

export type NoteResult =
  | { ok: true; note: Note & { source: "api" | "fallback" } }
  | { ok: false; status: 429; retryAfter: number }
  | { ok: false; status: 503 };

/** Picks an unseen Turkish + Farsi pair from the original database (texts unchanged). */
export function fallbackNote(seen: Set<string>, rand: () => number = Math.random): (Note & { source: "fallback" }) | null {
  const tr = DB.turkish;
  const fa = DB.farsi;
  if (!tr.length || !fa.length) return null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const t = tr[Math.floor(rand() * tr.length)]!;
    const f = fa[Math.floor(rand() * fa.length)]!;
    const n = { tr: t.text, fa: f.text, anlam: f.meaning };
    if (!seen.has(noteKey(n))) return { ...n, source: "fallback" };
  }
  const t = tr[Math.floor(rand() * tr.length)]!;
  const f = fa[Math.floor(rand() * fa.length)]!;
  return { tr: t.text, fa: f.text, anlam: f.meaning, source: "fallback" };
}

const NoteSchema = z.object({ tr: z.string(), fa: z.string(), anlam: z.string() });

let client: Anthropic | null = null;
function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic({ timeout: 20_000, maxRetries: 1 });
  return client;
}

async function askClaude(history: string[]): Promise<Note | null> {
  const c = getClient();
  if (!c) return null;
  const avoid = history.length
    ? `\n\nBu ziyarette daha önce verilen notlar (tekrar etme):\n${history.map((h) => `- ${h}`).join("\n")}`
    : "";
  try {
    const response = await c.messages.parse({
      model: MODEL,
      max_tokens: 600,
      system: [
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
        { type: "text", text: JSON_INSTRUCTION },
      ],
      messages: [{ role: "user", content: USER_PROMPT + avoid }],
      output_config: { format: zodOutputFormat(NoteSchema) },
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return null;
    return validateNote(response.parsed_output);
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) console.warn("[note] provider rate limited");
    else if (error instanceof Anthropic.AuthenticationError) console.warn("[note] provider authentication failed");
    else if (error instanceof Anthropic.APIError) console.warn(`[note] provider error ${error.status}`);
    else console.warn("[note] provider unavailable");
    return null;
  }
}

export async function getNote(sid: string, now = Date.now()): Promise<NoteResult> {
  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    dailyApiCalls = 0;
  }
  const s = stateFor(sid, now);
  const retry = MESSAGE_COOLDOWN_SECONDS - (now - s.lastAt) / 1000;
  if (retry > 0) return { ok: false, status: 429, retryAfter: Math.max(1, Math.ceil(retry)) };
  s.lastAt = now;

  if (s.apiCalls < SESSION_API_CAP && dailyApiCalls < DAILY_API_CAP && getClient()) {
    s.apiCalls += 1;
    dailyApiCalls += 1;
    const note = await askClaude(s.history.slice(-6));
    if (note && !s.seen.has(noteKey(note))) {
      s.seen.add(noteKey(note));
      s.history.push(note.tr);
      return { ok: true, note: { ...note, source: "api" } };
    }
  }
  const fb = fallbackNote(s.seen);
  if (!fb) return { ok: false, status: 503 };
  s.seen.add(noteKey(fb));
  return { ok: true, note: fb };
}

/** Test hook. */
export function _resetNoteState() {
  sessions.clear();
  dailyApiCalls = 0;
}
