/** All money is integer paise. Rupees appear only at the edges (CSV input, display). */

/** "47.00", "₹1,250.5", 47 → paise. Exact for strings (no float maths). */
export function rupeesToPaise(rupees: number | string): number {
  if (typeof rupees === "number") {
    if (!Number.isFinite(rupees) || rupees < 0) throw new RangeError(`Invalid rupee amount: ${rupees}`);
    return Math.round(rupees * 100);
  }
  const s = rupees.replace(/[₹,\s]/g, "").replace(/^rs\.?/i, "");
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m || m[1] === undefined) throw new RangeError(`Invalid rupee amount: ${rupees}`);
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

export function unitPaise(mrpPaise: number, packSize: number): number {
  if (!Number.isInteger(mrpPaise) || mrpPaise < 0) throw new RangeError(`Invalid mrpPaise: ${mrpPaise}`);
  if (!Number.isInteger(packSize) || packSize <= 0) throw new RangeError(`Invalid packSize: ${packSize}`);
  return Math.round(mrpPaise / packSize);
}

export const DAYS_PER_MONTH = 30;

export const monthlyPaise = (unit: number, perDay: number): number => Math.round(unit * perDay * DAYS_PER_MONTH);

const FREQUENCY: Readonly<Record<string, number>> = {
  od: 1,
  qd: 1,
  hs: 1,
  daily: 1,
  "once daily": 1,
  bd: 2,
  bid: 2,
  "twice daily": 2,
  tds: 3,
  tid: 3,
  qid: 4,
  sos: 0,
  prn: 0,
};

/** Doses per day from a prescription pattern, or null when it can't be read. */
export function dosesPerDay(raw: string): number | null {
  const s = raw.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
  const freq = FREQUENCY[s];
  if (freq !== undefined) return freq;
  const parts = s.split(/\s*[-–]\s*/);
  if (parts.length >= 3 && parts.length <= 4 && parts.every((p) => /^(\d+(\.\d+)?|½|1\/2)$/.test(p))) {
    const total = parts.reduce((sum, p) => sum + (p === "½" || p === "1/2" ? 0.5 : Number(p)), 0);
    return total;
  }
  return null;
}

/** Unknown patterns default to 1 dose/day, flagged as assumed. */
export function resolveDosesPerDay(raw: string | undefined): { value: number; assumed: boolean } {
  const parsed = raw ? dosesPerDay(raw) : null;
  return parsed === null ? { value: 1, assumed: true } : { value: parsed, assumed: false };
}

const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });

/** 11550000 → "₹1,15,500"; 4750 → "₹47.50". */
export function formatINR(paise: number): string {
  if (!Number.isInteger(paise)) throw new RangeError(`paise must be an integer: ${paise}`);
  return paise % 100 === 0 ? inr0.format(paise / 100) : inr2.format(paise / 100);
}
