"use client";
import type { V3Content } from "@/lib/content/types";

const Icon = {
  music: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M9 18V6l10-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </svg>
  ),
  fx: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    </svg>
  ),
  calm: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M3 12c3-4 6-4 9 0s6 4 9 0" />
    </svg>
  ),
  lab: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M12 2l1.8 5.6L19.5 9l-5.7 1.4L12 16l-1.8-5.6L4.5 9l5.7-1.4z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
    </svg>
  ),
};

export function TopBar(p: {
  label: string;
  v3: V3Content;
  music: boolean;
  fx: boolean;
  calm: boolean;
  audioSupported: boolean;
  showLab: boolean;
  onMusic: () => void;
  onFx: () => void;
  onCalm: () => void;
  onLab: () => void;
}) {
  return (
    <header className="topbar">
      <div className="stage-label">{p.label}</div>
      <div className="controls">
        {p.showLab && (
          <button className="icon-btn" type="button" onClick={p.onLab} aria-label={p.v3.lab.open} title={p.v3.lab.open} data-testid="open-lab">
            {Icon.lab}
          </button>
        )}
        {p.audioSupported && (
          <>
            <button
              className="icon-btn"
              type="button"
              onClick={p.onMusic}
              aria-pressed={p.music}
              aria-label={`${p.v3.music.label}: ${p.music ? p.v3.music.on : p.v3.music.off}`}
              title={p.music ? p.v3.music.on : p.v3.music.off}
            >
              {Icon.music}
            </button>
            <button
              className="icon-btn"
              type="button"
              onClick={p.onFx}
              aria-pressed={p.fx}
              aria-label={p.fx ? p.v3.sound.on : p.v3.sound.off}
              title={p.fx ? p.v3.sound.on : p.v3.sound.off}
            >
              {Icon.fx}
            </button>
          </>
        )}
        <button
          className="icon-btn"
          type="button"
          onClick={p.onCalm}
          aria-pressed={p.calm}
          aria-label={p.calm ? p.v3.motion.calm : p.v3.motion.full}
          title={p.calm ? p.v3.motion.calm : p.v3.motion.full}
        >
          {Icon.calm}
        </button>
      </div>
    </header>
  );
}
