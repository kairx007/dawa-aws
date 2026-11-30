"use client";

import { useState } from "react";
import type { MatchItem, ScanResult } from "@ds/shared";
import type { Strings } from "@/lib/i18n";
import { Button, Card, Chip, Icon } from "./ui";

type Unit = "mg" | "mcg";

interface Edit {
  brand: string;
  /** As the user sees them: strengths under 1 mg are shown and edited in mcg (25 mcg, not 0.025 mg). */
  strengths: string[];
  units: Unit[];
  doses: number | null;
}

const unitFor = (mg: number | null): Unit => (mg !== null && mg < 1 ? "mcg" : "mg");

const toEdit = (i: MatchItem): Edit => ({
  brand: i.brand ?? i.brandAsWritten ?? "",
  units: i.salts.map((s) => unitFor(s.strengthMg)),
  strengths: i.salts.map((s) => (s.strengthMg === null ? "" : String(unitFor(s.strengthMg) === "mcg" ? Math.round(s.strengthMg * 1000 * 1000) / 1000 : s.strengthMg))),
  doses: i.dosesPerDay,
});

/** Apply edits; every item the user has seen here is treated as confirmed (confidence 1). */
function applyEdit(item: MatchItem, e: Edit): MatchItem {
  const brand = e.brand.trim() || null;
  return {
    ...item,
    brand,
    brandAsWritten: brand ?? item.brandAsWritten,
    salts: item.salts.map((s, i) => {
      const v = Number(e.strengths[i]);
      const mg = e.units[i] === "mcg" ? v / 1000 : v;
      return { ...s, strengthMg: e.strengths[i] && Number.isFinite(v) && v > 0 ? mg : null };
    }),
    dosesPerDay: e.doses,
    confidence: 1,
  };
}

export function Confirm({ t, result, onRecalc, onSkip }: { t: Strings; result: ScanResult; onRecalc: (items: MatchItem[]) => void; onSkip: () => void }) {
  const [edits, setEdits] = useState<Edit[]>(() => result.items.map((i) => toEdit(i.input)));
  const set = (idx: number, patch: Partial<Edit>) => setEdits((all) => all.map((e, i) => (i === idx ? { ...e, ...patch } : e)));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-brand-900">{t.confirmTitle}</h1>
        <p className="mt-1.5 text-[15px] text-muted">{t.confirmIntro}</p>
      </div>

      {result.items.map((item, idx) => {
        if (!item.needsConfirmation) return null;
        const e = edits[idx];
        if (!e) return null;
        return (
          <Card key={idx} className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-muted">{item.input.brandAsWritten ?? item.input.brand}</p>
              <Chip tone="amber">
                <Icon.Alert width={13} height={13} /> {t.chips.confirm}
              </Chip>
            </div>
            <label className="block">
              <span className="text-sm font-semibold text-ink">{t.brand}</span>
              <input value={e.brand} onChange={(ev) => set(idx, { brand: ev.target.value })} className="mt-1 h-12 w-full rounded-xl bg-paper px-3 text-base text-ink ring-1 ring-line" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              {item.input.salts.map((s, si) => (
                <label key={s.name} className="block">
                  <span className="block text-sm font-semibold text-ink">{t.strength.replace("(mg)", `(${e.units[si] ?? "mg"})`)}</span>
                  <span className="block truncate text-xs text-muted">{s.name}</span>
                  <input
                    inputMode="decimal"
                    value={e.strengths[si] ?? ""}
                    onChange={(ev) => set(idx, { strengths: e.strengths.map((v, k) => (k === si ? ev.target.value.replace(/[^\d.]/g, "") : v)) })}
                    className="mt-1 h-12 w-full rounded-xl bg-paper px-3 text-base tabular-nums text-ink ring-1 ring-line"
                  />
                </label>
              ))}
              <label className="block">
                <span className="text-sm font-semibold text-ink">{t.dosesPerDay}</span>
                <select
                  value={e.doses ?? ""}
                  onChange={(ev) => set(idx, { doses: ev.target.value === "" ? null : Number(ev.target.value) })}
                  className="mt-1 h-12 w-full rounded-xl bg-paper px-3 text-base text-ink ring-1 ring-line"
                >
                  <option value="">—</option>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                  <option value={0}>SOS</option>
                </select>
              </label>
            </div>
          </Card>
        );
      })}

      <Button className="h-14 text-lg" onClick={() => onRecalc(result.items.map((i, idx) => (edits[idx] ? applyEdit(i.input, edits[idx]) : i.input)))}>
        <Icon.Refresh /> {t.recalc}
      </Button>
      <Button variant="ghost" onClick={onSkip}>
        {t.skip} <Icon.Arrow />
      </Button>
    </div>
  );
}
