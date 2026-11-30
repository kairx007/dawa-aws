"use client";

import type { Lang } from "@/lib/api";
import { LANG_ORDER, STRINGS } from "@/lib/i18n";
import { Logo } from "./ui";

export function Header({ lang, onLang, onHome }: { lang: Lang; onLang: (l: Lang) => void; onHome: () => void }) {
  const t = STRINGS[lang];
  return (
    <header className="sticky top-0 z-10 border-b border-line/70 bg-paper/90 backdrop-blur">
      <div className="mx-auto flex max-w-md items-center justify-between gap-3 px-4 py-3">
        <button onClick={onHome} className="flex min-h-12 items-center gap-2.5 rounded-xl pr-2">
          <Logo size={34} />
          <span className="text-left leading-tight">
            <span className="block text-[17px] font-extrabold tracking-tight text-brand-900">Dawa Saathi</span>
            <span className="block text-xs font-normal text-muted">दवा साथी</span>
          </span>
        </button>
        <label className="sr-only" htmlFor="lang">
          {t.language}
        </label>
        <select
          id="lang"
          value={lang}
          onChange={(e) => onLang(e.target.value as Lang)}
          className="min-h-12 rounded-xl bg-card px-3 text-sm font-semibold text-ink ring-1 ring-line"
        >
          {LANG_ORDER.map((l) => (
            <option key={l} value={l}>
              {STRINGS[l].langName}
            </option>
          ))}
        </select>
      </div>
    </header>
  );
}

export function Disclaimer({ text }: { text: string }) {
  return (
    <p role="note" className="flex items-start gap-2.5 rounded-2xl bg-saffron-50 px-4 py-3 text-sm font-normal text-saffron-700 ring-1 ring-inset ring-saffron-500/25">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 shrink-0" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5m0-8.5v.5" strokeLinecap="round" />
      </svg>
      <span>{text}</span>
    </p>
  );
}
