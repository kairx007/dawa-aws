"use client";

import { useState } from "react";
import type { ScanItem, ScanResult } from "@ds/shared";
import { monthly, rupees, saltsLabel } from "@/lib/format";
import type { Strings } from "@/lib/i18n";
import { Disclaimer } from "./Header";
import { Button, Card, Chip, Icon } from "./ui";

function SavingsBanner({ t, result }: { t: Strings; result: ScanResult }) {
  const { monthlySavingPaise, yearlySavingPaise } = result.totals;
  const withGeneric = result.items.filter((i) => i.generic).length;
  return (
    <section aria-live="polite" className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 p-6 text-white shadow-[0_20px_40px_-20px_rgba(6,58,41,0.8)]">
      <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
      <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-8 h-40 w-40 rounded-full bg-saffron-500/20" />
      {monthlySavingPaise >= 100 ? (
        <div className="relative">
          <p className="text-[15px] font-normal text-white/85">{t.saveLead}</p>
          <p className="mt-1 text-[56px] font-extrabold leading-none tracking-tight text-saffron-500 [text-shadow:0_2px_0_rgba(0,0,0,0.15)]">
            {rupees(monthlySavingPaise)}
            <span className="ml-1 text-xl font-extrabold text-white/80">{t.perMonth}</span>
          </p>
          <p className="mt-3 inline-block rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">{t.saveYear(rupees(yearlySavingPaise))}</p>
          <p className="sr-only">{t.saveMonth(rupees(monthlySavingPaise))}</p>
        </div>
      ) : (
        <div className="relative">
          <p className="text-2xl font-extrabold leading-snug">{withGeneric > 0 ? t.optionsFound(withGeneric) : t.noneFound}</p>
          {withGeneric > 0 && <p className="mt-2 text-[15px] text-white/85">{t.optionsNote}</p>}
        </div>
      )}
      {result.audioUrl && (
        <div className="relative mt-5 rounded-2xl bg-white/12 p-3 ring-1 ring-inset ring-white/20">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Icon.Speaker width={18} height={18} /> {t.listen}
          </p>
          <audio controls preload="none" src={result.audioUrl} className="h-10 w-full" aria-label={t.listen} />
        </div>
      )}
    </section>
  );
}

function statusChip(t: Strings, item: ScanItem) {
  if (item.needsConfirmation && item.status !== "NO_GENERIC")
    return (
      <Chip tone="amber">
        <Icon.Alert width={13} height={13} /> {t.chips.confirm}
      </Chip>
    );
  const tone = item.status === "MATCHED" ? "green" : item.status === "BRAND_PRICE_UNKNOWN" ? "amber" : "grey";
  return (
    <Chip tone={tone}>
      {item.status === "MATCHED" && <Icon.Check width={13} height={13} />} {t.chips[item.status]}
    </Chip>
  );
}

function MedicineRow({ t, item }: { t: Strings; item: ScanItem }) {
  const name = item.input.brand ?? item.input.brandAsWritten ?? "—";
  const salts = saltsLabel(item);
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-extrabold text-ink">{name}</h3>
          {salts && (
            <p className="mt-0.5 text-xs text-muted">
              {t.contains}: <span className="font-normal">{salts}</span>
            </p>
          )}
        </div>
        <div className="shrink-0">{statusChip(t, item)}</div>
      </div>

      {item.generic ? (
        <>
          <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
            <div className="rounded-2xl bg-paper p-3 ring-1 ring-line">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t.youPay}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-ink/70">
                {item.brandPrice ? (
                  <>
                    {rupees(monthly(item.brandPrice.unitPaise, item))}
                    <span className="text-xs font-semibold">{t.perMonth}</span>
                  </>
                ) : (
                  "—"
                )}
              </p>
            </div>
            <span className="grid place-items-center text-brand-600" aria-hidden>
              <Icon.Arrow />
            </span>
            <div className="rounded-2xl bg-brand-50 p-3 ring-1 ring-brand-600/20">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">{t.janAushadhi}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-brand-700">
                {rupees(monthly(item.generic.unitPaise, item))}
                <span className="text-xs font-semibold">{t.perMonth}</span>
              </p>
            </div>
          </div>
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-muted">{item.generic.name}</p>
          {item.monthlySavingPaise > 0 && (
            <p className="mt-3 inline-flex rounded-full bg-saffron-50 px-3 py-1 text-sm font-extrabold text-saffron-700 ring-1 ring-inset ring-saffron-500/25">
              {t.saveMonth(rupees(item.monthlySavingPaise))}
            </p>
          )}
        </>
      ) : (
        <p className="mt-3 rounded-2xl bg-paper px-3 py-2.5 text-sm text-muted ring-1 ring-line">{t.noGenericNote}</p>
      )}
    </Card>
  );
}

export function Results({ t, result, kendras, onNew }: { t: Strings; result: ScanResult; kendras: React.ReactNode; onNew: () => void }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const text = `${t.shareText(rupees(result.totals.monthlySavingPaise))} ${t.disclaimer}`;
    try {
      if (navigator.share) await navigator.share({ title: "Dawa Saathi", text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* user cancelled */
    }
  };

  return (
    <div className="space-y-5">
      <SavingsBanner t={t} result={result} />
      <Disclaimer text={t.disclaimer} />
      <section className="space-y-3" aria-label={t.janAushadhi}>
        {result.items.map((item, i) => (
          <MedicineRow key={`${item.input.brandAsWritten ?? item.input.brand}-${i}`} t={t} item={item} />
        ))}
      </section>
      {kendras}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={share}>
          <Icon.Share /> {copied ? t.copied : t.share}
        </Button>
        <Button variant="secondary" onClick={onNew}>
          <Icon.Camera /> <span className="truncate">{t.newScan}</span>
        </Button>
      </div>
    </div>
  );
}
