"use client";

import { useRef, useState } from "react";
import type { Strings } from "@/lib/i18n";
import { Button, Card, Icon } from "./ui";

export function Home({ t, pin, onPin, onFile }: { t: Strings; pin: string; onPin: (p: string) => void; onFile: (f: File) => void }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [touched, setTouched] = useState(false);
  const pinInvalid = touched && pin.length > 0 && !/^[1-9]\d{5}$/.test(pin);

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) onFile(f);
  };

  return (
    <div className="space-y-6">
      <section className="pt-2">
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-600/15">
          <Icon.Check width={14} height={14} /> Jan Aushadhi · PMBJP
        </p>
        <h1 className="text-[34px] font-extrabold leading-[1.1] tracking-tight text-brand-900">{t.tagline}</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-muted">{t.promise}</p>
      </section>

      <Card className="space-y-4 p-4">
        <div>
          <label htmlFor="pin" className="block text-sm font-semibold text-ink">
            {t.pinLabel}
          </label>
          <p id="pin-hint" className="mt-0.5 text-xs text-muted">
            {t.pinHint}
          </p>
          <input
            id="pin"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            placeholder="400076"
            value={pin}
            onBlur={() => setTouched(true)}
            onChange={(e) => onPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            aria-describedby="pin-hint"
            aria-invalid={pinInvalid}
            className="mt-2 h-12 w-full rounded-xl bg-paper px-4 text-lg font-semibold tracking-[0.2em] text-ink ring-1 ring-line placeholder:font-normal placeholder:tracking-normal placeholder:text-muted/60 aria-[invalid=true]:ring-danger-700"
          />
          {pinInvalid && <p className="mt-1 text-xs font-normal text-danger-700">{t.pinInvalid}</p>}
        </div>

        <Button className="h-16 text-lg" onClick={() => camera.current?.click()}>
          <Icon.Camera /> {t.scan}
        </Button>
        <Button variant="secondary" onClick={() => gallery.current?.click()}>
          <Icon.Image /> {t.gallery}
        </Button>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} aria-label={t.scan} />
        <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp,image/*" className="hidden" onChange={pick} aria-label={t.gallery} />

        <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
          <Icon.Lock width={14} height={14} /> {t.privacy}
        </p>
      </Card>

      <section aria-labelledby="how">
        <h2 id="how" className="mb-3 text-sm font-extrabold uppercase tracking-wider text-muted">
          {t.howTitle}
        </h2>
        <ol className="space-y-2.5">
          {t.how.map((step, i) => (
            <li key={step} className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3 ring-1 ring-line">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-extrabold text-white">{i + 1}</span>
              <span className="text-[15px] font-normal text-ink">{step}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export function Preview({ t, url, onUse, onRetake }: { t: Strings; url: string; onUse: () => void; onRetake: () => void }) {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-brand-900">{t.previewTitle}</h1>
      <div className="overflow-hidden rounded-3xl bg-card ring-1 ring-line">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="max-h-[56vh] w-full object-contain" />
      </div>
      <Button className="h-14 text-lg" onClick={onUse}>
        <Icon.Check /> {t.usePhoto}
      </Button>
      <Button variant="secondary" onClick={onRetake}>
        <Icon.Refresh /> {t.retake}
      </Button>
    </div>
  );
}
