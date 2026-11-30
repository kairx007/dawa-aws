import { canonicalForm, canonicalRelease, formatMg, normaliseSaltName, toMg, type StrengthUnit } from "../../../shared/src/index.ts";

export interface ParsedName {
  salts: string; // "name:mg;name:mg" (CSV format in DATA_MODEL.md)
  form: string;
  release: string;
}

export type ParseOutcome = { ok: true; value: ParsedName } | { ok: false; reason: string };

/** Words that describe the dosage form / release / pharmacopoeia, not the salt. */
const NOISE =
  /\b(soft|hard|gelatin|tablets?|capsules?|caps?|injections?|infusion|syrup|suspension|oral|solution|liquid|drops|cream|ointment|gel|lotion|inhaler|rotacaps?|respules?|powder|sachets?|granules|for|prolonged|extended|sustained|modified|controlled|release|released|gastro[\s-]?resistant|enteric|coated|film[\s-]?coated|delayed|dispersible|chewable|uncoated|orally|disintegrating|mouth|dissolving|ip|bp|usp|i\.p\.?|b\.p\.?|sr|er|xr|cr|mr|ec|dr)\b/gi;

const STRENGTH = /(\d+(?:\.\d+)?)\s*(mg|mcg|µg|ug|gm|g)\b(?!\s*\/|\s*per\b)/gi;
const SEPARATORS = /\s*(?:,|\+|&|\band\b|\bwith\b)\s*/i;

/** Liquids/topicals with concentrations or non-mg units can't be matched by exact mg strength. */
const UNSUPPORTED = /%|\biu\b|\bunits?\b|\bper\s*\d*\.?\d*\s*(ml|g|gm|dose|actuation)\b|\/\s*\d*\s*(ml|g|gm)\b/i;

const toUnit = (u: string): StrengthUnit => {
  const l = u.toLowerCase();
  return l === "gm" ? "g" : (l as StrengthUnit);
};

const cleanName = (s: string): string =>
  s
    .replace(NOISE, " ")
    .replace(/[^A-Za-z\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:(?:and|with|-)\s*)+/i, "")
    .replace(/\s*-\s*$/, "")
    .trim();

/**
 * Parse a PMBJP generic name, e.g. "Aceclofenac 100mg and Paracetamol 325mg Tablets"
 * → salts "aceclofenac:100;paracetamol:325", form "tab", release "ir".
 * Returns a reason instead of guessing when the name is ambiguous.
 */
export function parseGenericName(raw: string): ParseOutcome {
  // Form and release come from the ORIGINAL name: "(Prolonged Release)" must not be lost.
  const form = canonicalForm(raw);
  const release = canonicalRelease(raw);
  if (UNSUPPORTED.test(raw)) return { ok: false, reason: "concentration or non-mg unit" };

  // "Co-trimoxazole (Sulphamethoxazole 800mg and Trimethoprim 160mg) Tablets": the salts are inside.
  const wrapped = /^([^(\d]*)\(([^)]*\d[^)]*)\)(.*)$/.exec(raw);
  const unwrapped = wrapped ? `${wrapped[2]} ${wrapped[3]}` : raw;
  // Other brackets ("(Diclofenac Diethylamine)", "(Prolonged Release)") carry no strength: drop them.
  const name = unwrapped.replace(/\([^)\d]*\)/g, " ").replace(/[()]/g, " ").replace(/\s+/g, " ").trim();

  const strengths = [...name.matchAll(STRENGTH)];
  if (strengths.length === 0) return { ok: false, reason: "no mg/mcg/g strength" };

  // Case 1: "Salt A 100mg and Salt B 325mg ..." — each strength follows its salt.
  const pairs: Array<{ name: string; mg: number }> = [];
  let cursor = 0;
  for (const m of strengths) {
    const before = cleanName(name.slice(cursor, m.index));
    cursor = (m.index ?? 0) + m[0].length;
    if (before) pairs.push({ name: before, mg: toMg(Number(m[1]), toUnit(m[2] ?? "mg")) });
  }

  // Case 2: "Salt A and Salt B Tablets 5 mg / 50 mg" — all names first, then strengths.
  const firstDigit = name.search(/\d/);
  const leadNames = cleanName(name.slice(0, firstDigit))
    .split(SEPARATORS)
    .map((s) => s.trim())
    .filter(Boolean);

  let salts: Array<{ name: string; mg: number }>;
  if (pairs.length === strengths.length && pairs.every((p) => !SEPARATORS.test(` ${p.name} `) || pairs.length === 1)) {
    salts = pairs;
  } else if (leadNames.length === strengths.length && leadNames.length > 1) {
    salts = leadNames.map((n, i) => {
      const m = strengths[i];
      return { name: n, mg: toMg(Number(m?.[1]), toUnit(m?.[2] ?? "mg")) };
    });
  } else {
    return { ok: false, reason: `salt/strength count mismatch (${leadNames.length} names, ${strengths.length} strengths)` };
  }

  // DATA_MODEL rounds mg to 3 decimals, so < 0.0005 mg (e.g. calcitriol 0.25 mcg) would become 0.
  if (salts.some((s) => s.mg <= 0)) return { ok: false, reason: "strength below 0.001 mg (saltKey rounds to 3 decimals)" };
  const normalised = salts.map((s) => ({ name: normaliseSaltName(s.name), mg: s.mg }));
  if (normalised.some((s) => !s.name || s.name.split(" ").length > 4))
    return { ok: false, reason: "salt name not recognisable" };

  return {
    ok: true,
    value: { salts: normalised.map((s) => `${s.name}:${formatMg(s.mg)}`).join(";"), form, release },
  };
}
