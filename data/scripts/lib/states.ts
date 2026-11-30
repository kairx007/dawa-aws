/** The 28 states and 8 union territories of India. */
export const STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh",
  "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
  "West Bengal",
] as const;

const norm = (s: string): string => s.toLowerCase().replace(/&/g, "and").replace(/^the\s+/, "").replace(/\s+/g, " ").trim();
const CANON = STATES.map((s) => ({ s, n: norm(s) }));

export interface StateMatch {
  state: string;
  /** Trailing text after the state name ("Himachal Pradesh Kangra" → "Kangra"). */
  rest: string;
}

/**
 * Match a raw state value: exact, "<State> <District>", or a truncated prefix that is
 * unique among states ("Jammu And", "Arunachal", "West"). Returns null for non-states.
 */
export function matchState(raw: string): StateMatch | null {
  const n = norm(raw);
  if (!n) return null;
  const exact = CANON.find((c) => c.n === n);
  if (exact) return { state: exact.s, rest: "" };
  const withDistrict = CANON.filter((c) => n.startsWith(`${c.n} `)).sort((a, b) => b.n.length - a.n.length)[0];
  if (withDistrict) return { state: withDistrict.s, rest: raw.trim().slice(withDistrict.s.length).trim() };
  if (n.length >= 4) {
    const truncated = CANON.filter((c) => c.n.startsWith(n));
    if (truncated.length === 1 && truncated[0]) return { state: truncated[0].s, rest: "" };
  }
  return null;
}

export const normaliseState = (raw: string): string | null => matchState(raw)?.state ?? null;
