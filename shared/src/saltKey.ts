import {
  CALCIUM_SALT_BASES,
  PHARMACOPOEIA_TOKENS,
  PROTECTED_REMAINDERS,
  SALT_ALIASES,
  SALT_SUFFIXES,
} from "./saltAliases.js";

export const FORMS = ["tab", "cap", "syr", "inj", "cream", "oint", "drops", "inhaler", "other"] as const;
export type Form = (typeof FORMS)[number];

export const RELEASES = ["ir", "mr", "dr"] as const;
export type Release = (typeof RELEASES)[number];

export type StrengthUnit = "mg" | "mcg" | "µg" | "ug" | "g";

export interface SaltInput {
  name: string;
  strength: number;
  /** Defaults to mg. */
  unit?: StrengthUnit;
}

export interface SaltKeyInput {
  salts: SaltInput[];
  /** Raw or canonical form, e.g. "Tablet", "tab". */
  form: string;
  /** Raw or canonical release, e.g. "SR", "mr". Empty means immediate release. */
  release?: string;
}

const alias = (name: string): string => SALT_ALIASES[name] ?? name;

/** Lowercase, drop pharmacopoeia tokens and salt-form suffixes, then apply aliases. */
export function normaliseSaltName(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[(),]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const direct = SALT_ALIASES[cleaned];
  if (direct) return direct;

  const tokens = cleaned.split(" ").filter((t) => t && !PHARMACOPOEIA_TOKENS.has(t));
  const kept = tokens.filter((t) => !SALT_SUFFIXES.has(t));
  let base = kept.join(" ");
  if (kept.length === 0 || PROTECTED_REMAINDERS.has(base)) base = tokens.join(" ");

  const withoutCalcium = base.split(" ").filter((t) => t !== "calcium").join(" ");
  if (withoutCalcium !== base && CALCIUM_SALT_BASES.has(alias(withoutCalcium))) base = withoutCalcium;

  return alias(base);
}

/** Convert a strength to mg, rounded to 3 decimals. */
export function toMg(value: number, unit: StrengthUnit = "mg"): number {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`Invalid strength: ${value}`);
  const factor = unit === "g" ? 1000 : unit === "mg" ? 1 : 0.001;
  return Math.round(value * factor * 1000) / 1000;
}

/** Format mg without trailing zeros: 500 → "500", 0.025 → "0.025". */
export const formatMg = (mg: number): string => String(Math.round(mg * 1000) / 1000);

const FORM_PATTERNS: ReadonlyArray<[RegExp, Form]> = [
  [/\b(inhaler|rotacaps?|respules?|mdi)\b/, "inhaler"],
  [/\b(tab|tabs|tablets?)\b/, "tab"],
  [/\b(cap|caps|capsules?)\b/, "cap"],
  [/\b(syr|syrup|susp|suspension|oral liquid|oral solution|liquid)\b/, "syr"],
  [/\b(inj|injection|vial|ampoule|ampule|amp)\b/, "inj"],
  [/\b(cream)\b/, "cream"],
  [/\b(oint|ointment)\b/, "oint"],
  [/\b(drops?|eye drops?|ear drops?)\b/, "drops"],
];

export function canonicalForm(raw: string): Form {
  const s = raw.toLowerCase();
  if ((FORMS as readonly string[]).includes(s.trim())) return s.trim() as Form;
  for (const [re, form] of FORM_PATTERNS) if (re.test(s)) return form;
  return "other";
}

const MR_RE = /\b(sr|er|xr|xl|cr|pr|mr|prolonged|extended|sustained|controlled|modified)\b/;
const DR_RE = /\b(ec|dr|enteric|gastro[\s-]?resistant|delayed)\b/;

export function canonicalRelease(raw = ""): Release {
  const s = raw.toLowerCase().replace(/[-_.]/g, " ");
  if (s.trim() === "ir") return "ir";
  if (MR_RE.test(s)) return "mr";
  if (DR_RE.test(s)) return "dr";
  return "ir";
}

/** `<salt1>:<mg1>+<salt2>:<mg2>#<form>#<release>`, salts sorted alphabetically. */
export function buildSaltKey(input: SaltKeyInput): string {
  if (input.salts.length === 0) throw new RangeError("At least one salt is required");
  const parts = input.salts
    .map((s) => {
      const name = normaliseSaltName(s.name);
      if (!name) throw new RangeError("Salt name is empty");
      return { name, mg: toMg(s.strength, s.unit ?? "mg") };
    })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.mg - b.mg))
    .map((s) => `${s.name}:${formatMg(s.mg)}`);
  return `${parts.join("+")}#${canonicalForm(input.form)}#${canonicalRelease(input.release)}`;
}

/** Parse the CSV `salts` column (`name:mg;name:mg`, `+` also accepted) into salt inputs in mg. */
export function parseSaltList(raw: string): SaltInput[] {
  const items = raw
    .split(/[;+]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length === 0) throw new RangeError("salts is empty");
  return items.map((item) => {
    const idx = item.lastIndexOf(":");
    const name = idx > 0 ? item.slice(0, idx).trim() : "";
    const strength = idx > 0 ? Number(item.slice(idx + 1)) : Number.NaN;
    if (!name || !Number.isFinite(strength) || strength <= 0) throw new RangeError(`Invalid salt entry: ${item}`);
    return { name, strength, unit: "mg" as const };
  });
}

/** Normalise a brand name for lookup keys: lowercase, alphanumerics separated by single spaces. */
export const normaliseBrand = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
