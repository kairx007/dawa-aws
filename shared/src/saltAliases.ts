/**
 * Salt name aliases, applied after lowercasing. Keys are full names (or common
 * misspellings); values are the canonical base molecule. Extend as new cases appear.
 */
export const SALT_ALIASES: Readonly<Record<string, string>> = {
  acetaminophen: "paracetamol",
  "amlodipine besylate": "amlodipine",
  "amlodipine besilate": "amlodipine",
  "levothyroxine sodium": "levothyroxine",
  "atorvastatin calcium": "atorvastatin",
  "rosuvastatin calcium": "rosuvastatin",
  "pantoprazole sodium": "pantoprazole",
  glimepride: "glimepiride",
  glimiperide: "glimepiride",
  metformine: "metformin",
  "thyroxine sodium": "levothyroxine",
  thyroxine: "levothyroxine",
  "vitamin d3": "cholecalciferol",
  "vitamin b12": "cyanocobalamin",
};

/** Salt-form suffix words that don't change the active molecule. */
export const SALT_SUFFIXES: ReadonlySet<string> = new Set([
  "hydrochloride",
  "hcl",
  "sodium",
  "potassium",
  "besylate",
  "besilate",
  "maleate",
  "mesylate",
  "succinate",
  "tartrate",
]);

/** `calcium` is stripped only when the remaining base is one of these. */
export const CALCIUM_SALT_BASES: ReadonlySet<string> = new Set(["atorvastatin", "rosuvastatin", "pitavastatin"]);

/**
 * When stripping a suffix would leave only one of these, the "suffix" is the active
 * ingredient (sodium bicarbonate, potassium chloride), so the name is kept as is.
 */
export const PROTECTED_REMAINDERS: ReadonlySet<string> = new Set([
  "chloride",
  "bicarbonate",
  "carbonate",
  "citrate",
  "phosphate",
  "gluconate",
  "lactate",
]);

/** Pharmacopoeia markers that are not part of the salt name. */
export const PHARMACOPOEIA_TOKENS: ReadonlySet<string> = new Set(["ip", "bp", "usp"]);
