"use client";

import { useEffect, useState } from "react";
import type { Strings } from "@/lib/i18n";
import { Card, Icon, Spinner } from "./ui";

export function Processing({ t, step, startedAt, thumb }: { t: Strings; step: number; startedAt: number; thumb?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        {thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className="h-16 w-16 rounded-2xl object-cover ring-1 ring-line" />
        )}
        <div>
          <h1 className="text-2xl font-extrabold text-brand-900">{t.procTitle}</h1>
          <p className="text-sm font-normal tabular-nums text-muted">{t.elapsed(elapsed)}</p>
        </div>
      </div>

      <Card className="p-2">
        <ol aria-live="polite" className="divide-y divide-line">
          {t.steps.map((label, i) => {
            const state = i < step ? "done" : i === step ? "active" : "todo";
            return (
              <li key={label} className="flex min-h-14 items-center gap-3 px-3" aria-current={state === "active" ? "step" : undefined}>
                <span className="grid h-8 w-8 shrink-0 place-items-center">
                  {state === "done" && (
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-white">
                      <Icon.Check width={16} height={16} />
                    </span>
                  )}
                  {state === "active" && <Spinner className="h-7 w-7" />}
                  {state === "todo" && <span className="h-3 w-3 rounded-full bg-line" />}
                </span>
                <span className={`text-[15px] ${state === "todo" ? "text-muted" : "font-semibold text-ink"}`}>{label}</span>
              </li>
            );
          })}
        </ol>
      </Card>

      {elapsed >= 30 && (
        <p role="status" className="rounded-2xl bg-saffron-50 px-4 py-3 text-sm font-normal text-saffron-700">
          {t.slow}
        </p>
      )}
    </div>
  );
}
