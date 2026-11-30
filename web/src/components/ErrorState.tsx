"use client";

import type { ApiErrorCode } from "@/lib/errors";
import type { Strings } from "@/lib/i18n";
import { Button, Card, Icon } from "./ui";

export type ErrorKind = ApiErrorCode | "FILE";

export function ErrorState({ t, code, onRetry, onHome }: { t: Strings; code: ErrorKind; onRetry: () => void; onHome: () => void }) {
  const e = t.errors;
  const message =
    code === "UNREADABLE_IMAGE" ? e.unreadable
    : code === "THROTTLED" ? e.throttled
    : code === "NETWORK" ? e.network
    : code === "OFFLINE" ? e.offline
    : code === "TIMEOUT" ? e.timeout
    : code === "FILE" ? e.file
    : e.generic;
  const unreadable = code === "UNREADABLE_IMAGE";

  return (
    <div role="alert" className="space-y-5">
      <Card className="p-6 text-center">
        <span className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${unreadable ? "bg-saffron-50 text-saffron-700" : "bg-danger-50 text-danger-700"}`}>
          {unreadable ? <Icon.Camera width={28} height={28} /> : <Icon.Alert width={28} height={28} />}
        </span>
        <h1 className="mt-4 text-xl font-extrabold text-ink">{message}</h1>
        {unreadable && (
          <ul className="mt-4 space-y-2 text-left">
            {e.tips.map((tip) => (
              <li key={tip} className="flex items-center gap-2.5 rounded-xl bg-paper px-3 py-2.5 text-[15px] text-ink ring-1 ring-line">
                <span className="text-brand-600">
                  <Icon.Check width={18} height={18} />
                </span>
                {tip}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Button className="h-14 text-lg" onClick={unreadable || code === "FILE" ? onHome : onRetry}>
        {unreadable || code === "FILE" ? <Icon.Camera /> : <Icon.Refresh />} {unreadable || code === "FILE" ? t.retake : t.tryAgain}
      </Button>
    </div>
  );
}
