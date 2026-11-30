import { formatINR, type ScanItem } from "@ds/shared";

const DAYS = 30;

/** "About" amounts: whole rupees, Indian grouping (₹1,15,500). */
export const rupees = (paise: number): string => formatINR(Math.round(paise / 100) * 100);

/** Monthly cost of one item at a unit price (null dose → 1/day, as the backend assumes). */
export const monthly = (unitPaise: number, item: ScanItem): number => unitPaise * (item.input.dosesPerDay ?? 1) * DAYS;

/** "metformin 500 mg + glimepiride 1 mg" */
export const saltsLabel = (item: ScanItem): string =>
  item.input.salts
    .map((s) => `${s.name} ${s.strengthMg === null ? "" : s.strengthMg < 1 ? `${Math.round(s.strengthMg * 1000)} mcg` : `${s.strengthMg} mg`}`.trim())
    .join(" + ");
