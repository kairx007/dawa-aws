"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MatchItem, ScanResult } from "@ds/shared";
import { Confirm } from "@/components/Confirm";
import { ErrorState, type ErrorKind } from "@/components/ErrorState";
import { Disclaimer, Header } from "@/components/Header";
import { Home, Preview } from "@/components/Home";
import { Kendras } from "@/components/Kendras";
import { Processing } from "@/components/Processing";
import { Results } from "@/components/Results";
import { ApiError, USE_MOCK, createScan, createUpload, putImage, type ImageType, type Lang } from "@/lib/api";
import { compressImage } from "@/lib/compress";
import { LANG_ORDER, STRINGS } from "@/lib/i18n";
import { MOCK_SCAN } from "@/lib/mock";

type Screen =
  | { name: "home" }
  | { name: "preview"; file: File; url: string }
  | { name: "processing"; step: number; startedAt: number; url?: string }
  | { name: "confirm"; result: ScanResult }
  | { name: "results"; result: ScanResult }
  | { name: "error"; code: ErrorKind; retry?: () => void };

const PIN_RE = /^[1-9]\d{5}$/;
const STEP_DELAYS_MS = [0, 0, 3500, 7000]; // steps 2–3 advance on a timer while the scan runs

export default function Page() {
  const [lang, setLang] = useState<Lang>("hi");
  const [pin, setPin] = useState("");
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const timers = useRef<number[]>([]);
  const [mock, setMock] = useState(false); // read after mount: USE_MOCK can depend on ?demo=1
  useEffect(() => setMock(USE_MOCK), []);
  const t = STRINGS[lang];

  // Restore preferences; in mock mode, ?state= jumps to a screen (demo + screenshots).
  useEffect(() => {
    const l = localStorage.getItem("ds.lang") as Lang | null;
    if (l && LANG_ORDER.includes(l)) setLang(l);
    const p = localStorage.getItem("ds.pin");
    if (p && PIN_RE.test(p)) setPin(p);
    if (!USE_MOCK) return;
    const s = new URLSearchParams(window.location.search).get("state");
    const now = Date.now();
    if (s === "processing") setScreen({ name: "processing", step: 2, startedAt: now - 6000 });
    if (s === "confirm") setScreen({ name: "confirm", result: MOCK_SCAN });
    if (s === "results") setScreen({ name: "results", result: { ...MOCK_SCAN, audioUrl: "/demo.mp3" } });
    if (s === "unreadable") setScreen({ name: "error", code: "UNREADABLE_IMAGE" });
    if (s === "busy") setScreen({ name: "error", code: "THROTTLED" });
    if (s === "offline") setScreen({ name: "error", code: "OFFLINE" });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("ds.lang", lang);
  }, [lang]);

  const savePin = useCallback((p: string) => {
    setPin(p);
    if (PIN_RE.test(p)) localStorage.setItem("ds.pin", p);
  }, []);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const goHome = () => {
    clearTimers();
    setScreen({ name: "home" });
    window.scrollTo({ top: 0 });
  };

  const show = (result: ScanResult) => {
    clearTimers();
    setScreen(result.items.some((i) => i.needsConfirmation) ? { name: "confirm", result } : { name: "results", result });
    window.scrollTo({ top: 0 });
  };

  const fail = (err: unknown, retry: () => void) => {
    clearTimers();
    setScreen({ name: "error", code: err instanceof ApiError ? err.code : "INTERNAL", retry });
  };

  /** Advance the friendly progress steps while the (synchronous) scan call runs. */
  const startScanSteps = (startedAt: number, url?: string) => {
    setScreen({ name: "processing", step: 1, startedAt, url });
    for (const step of [2, 3]) {
      timers.current.push(window.setTimeout(() => setScreen((s) => (s.name === "processing" && s.step < step ? { ...s, step } : s)), STEP_DELAYS_MS[step]));
    }
  };

  const scanPhoto = async (file: File, url: string) => {
    const startedAt = Date.now();
    setScreen({ name: "processing", step: 0, startedAt, url });
    try {
      const blob = await compressImage(file);
      const type = (blob.type || "image/jpeg") as ImageType;
      const upload = await createUpload(type === "image/png" || type === "image/webp" ? type : "image/jpeg");
      await putImage(upload.uploadUrl, blob, type === "image/png" || type === "image/webp" ? type : "image/jpeg");
      startScanSteps(startedAt, url);
      const result = await createScan({ key: upload.key, lang, ...(PIN_RE.test(pin) ? { pin } : {}) }, file.name.toLowerCase());
      show(result);
    } catch (err) {
      fail(err, () => void scanPhoto(file, url));
    }
  };

  const recalc = async (items: MatchItem[]) => {
    const startedAt = Date.now();
    startScanSteps(startedAt);
    try {
      const result = await createScan({ items, lang, ...(PIN_RE.test(pin) ? { pin } : {}) });
      clearTimers();
      setScreen({ name: "results", result });
      window.scrollTo({ top: 0 });
    } catch (err) {
      fail(err, () => void recalc(items));
    }
  };

  const onFile = (file: File) => {
    if (!file.type.startsWith("image/")) return setScreen({ name: "error", code: "FILE" });
    setScreen({ name: "preview", file, url: URL.createObjectURL(file) });
  };

  return (
    <>
      <Header lang={lang} onLang={setLang} onHome={goHome} />
      <main className="mx-auto max-w-md px-4 pb-16 pt-5">
        {screen.name === "home" && <Home t={t} pin={pin} onPin={savePin} onFile={onFile} />}
        {screen.name === "preview" && <Preview t={t} url={screen.url} onUse={() => void scanPhoto(screen.file, screen.url)} onRetake={goHome} />}
        {screen.name === "processing" && <Processing t={t} step={screen.step} startedAt={screen.startedAt} thumb={screen.url} />}
        {screen.name === "confirm" && (
          <Confirm t={t} result={screen.result} onRecalc={(items) => void recalc(items)} onSkip={() => setScreen({ name: "results", result: screen.result })} />
        )}
        {screen.name === "results" && (
          <Results t={t} result={screen.result} onNew={goHome} kendras={<Kendras t={t} initialPin={screen.result.pin ?? pin} onPin={savePin} />} />
        )}
        {screen.name === "error" && <ErrorState t={t} code={screen.code} onHome={goHome} onRetry={screen.retry ?? goHome} />}

        {screen.name !== "results" && (
          <footer className="mt-10">
            <Disclaimer text={t.disclaimer} />
            {mock && <p className="mt-3 text-center text-xs text-muted">Demo mode — sample data</p>}
          </footer>
        )}
      </main>
    </>
  );
}
