"use client";

import { useEffect, useState } from "react";
import type { KendrasResponse } from "@ds/shared";
import { getKendras } from "@/lib/api";
import type { Strings } from "@/lib/i18n";
import { Button, Card, Icon, Spinner } from "./ui";

export function Kendras({ t, initialPin, onPin }: { t: Strings; initialPin: string; onPin: (p: string) => void }) {
  const [pin, setPin] = useState(initialPin);
  const [data, setData] = useState<KendrasResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const valid = /^[1-9]\d{5}$/.test(pin);

  const load = async (p: string) => {
    setLoading(true);
    setFailed(false);
    try {
      setData(await getKendras(p));
      onPin(p);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (/^[1-9]\d{5}$/.test(initialPin)) void load(initialPin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section aria-labelledby="kendras" className="space-y-3">
      <h2 id="kendras" className="flex items-center gap-2 text-lg font-extrabold text-brand-900">
        <Icon.Map /> {t.kendrasTitle}
      </h2>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) void load(pin);
        }}
      >
        <label htmlFor="kpin" className="sr-only">
          {t.pinLabel}
        </label>
        <input
          id="kpin"
          inputMode="numeric"
          maxLength={6}
          placeholder={t.pinLabel}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="h-12 min-w-0 flex-1 rounded-xl bg-card px-4 text-base font-semibold tracking-widest text-ink ring-1 ring-line placeholder:font-normal placeholder:tracking-normal"
        />
        <Button type="submit" fit disabled={!valid || loading} className="px-4">
          {loading ? <Spinner className="border-white/40 border-t-white" /> : t.findKendras}
        </Button>
      </form>

      <div aria-live="polite" className="space-y-3">
        {failed && <p className="text-sm font-normal text-danger-700">{t.errors.network}</p>}
        {data?.matchType === "NEARBY_PIN" && <p className="text-sm text-muted">{t.kendrasNearby}</p>}
        {data?.matchType === "NONE" && <p className="text-sm text-muted">{t.kendrasNone}</p>}
        {data?.kendras.map((k) => (
          <Card key={k.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-extrabold text-ink">{k.name}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {k.address}
                  {k.district ? `, ${k.district}` : ""} — <span className="font-semibold tabular-nums text-ink">{k.pin}</span>
                </p>
              </div>
            </div>
            <div className={`mt-3 grid gap-2 ${k.phone ? "grid-cols-2" : "grid-cols-1"}`}>
              <a href={k.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 font-semibold text-white">
                <Icon.Map width={18} height={18} /> {t.directions}
              </a>
              {k.phone && (
                <a href={`tel:${k.phone}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-card px-4 font-semibold text-brand-700 ring-1 ring-inset ring-brand-600/40">
                  <Icon.Phone width={18} height={18} /> {t.call}
                </a>
              )}
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
