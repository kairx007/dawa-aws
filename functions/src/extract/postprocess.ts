import {
  canonicalForm,
  canonicalRelease,
  dosesPerDay,
  normaliseSaltName,
  type ExtractedItem,
  type ModelItem,
} from "@ds/shared";

export type ImageFormat = "jpeg" | "png" | "webp";

/** Detect the image format from magic bytes (never trust the file extension). */
export function detectImageFormat(bytes: Uint8Array): ImageFormat | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  )
    return "webp";
  return null;
}

const RELEASE_MARKER = /\b(sr|er|xr|xl|cr|pr|mr|ec|dr|prolonged|extended|sustained|controlled|modified|enteric|delayed)\b/i;
const FORM_MARKER = /\b(tab|tabs|tablets?|cap|caps|capsules?|syr|syp|syrup|susp|suspension|inj|injection|cream|oint|ointment|drops?)\b/i;
/** 10+ digits (spaces/dashes allowed) looks like a phone number, never a medicine. */
const PII_DIGITS = /(?:\d[\s-]?){10,}/;

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Deterministic clean-up of model output. Release and form come from the written text
 * whenever it names them (the database decides, not the model).
 */
export function postprocessItem(item: ModelItem): ExtractedItem | null {
  const written = item.brandAsWritten;
  if (PII_DIGITS.test(written) || (item.brand && PII_DIGITS.test(item.brand))) return null;

  const release = RELEASE_MARKER.test(written) ? canonicalRelease(written) : item.release;
  const formText = written.replace(/\bsyp\b/gi, "syrup");
  const textForm = FORM_MARKER.test(formText) ? canonicalForm(formText) : "other";
  const form = textForm !== "other" ? textForm : item.form;

  const salts = item.salts.map((s) => ({ name: normaliseSaltName(s.name), strengthMg: s.strengthMg }));
  const perDay = item.dosesPerDay ?? (item.doseText ? dosesPerDay(item.doseText) : null);

  let confidence = item.confidence;
  if (salts.length === 0 || salts.some((s) => s.strengthMg === null)) confidence -= 0.2;

  return {
    brandAsWritten: written,
    brand: item.brand,
    salts,
    form,
    release,
    dosesPerDay: perDay,
    durationDays: item.durationDays,
    confidence: round2(Math.min(1, Math.max(0, confidence))),
  };
}

/** Post-process all items, dropping PII-looking rows and duplicates. */
export function postprocess(items: ModelItem[]): ExtractedItem[] {
  const seen = new Set<string>();
  const out: ExtractedItem[] = [];
  for (const raw of items) {
    const item = postprocessItem(raw);
    if (!item) continue;
    const key = item.brandAsWritten.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}
