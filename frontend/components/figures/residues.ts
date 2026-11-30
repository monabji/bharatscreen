/**
 * One source of truth for the amino-acid chemistry palette, shared by the
 * genetic-code plate and the report's protein strip.
 */
export type Chem = "nonpolar" | "polar" | "acidic" | "basic" | "stop";

export const CHEM_OF: Record<string, Chem> = {
  G: "nonpolar", A: "nonpolar", V: "nonpolar", L: "nonpolar", I: "nonpolar",
  M: "nonpolar", P: "nonpolar", F: "nonpolar", W: "nonpolar",
  S: "polar", T: "polar", C: "polar", Y: "polar", N: "polar", Q: "polar",
  D: "acidic", E: "acidic",
  K: "basic", R: "basic", H: "basic",
  "*": "stop",
};

export const CHEM_COLOR: Record<Exclude<Chem, "stop">, string> = {
  nonpolar: "#dbe6dc",
  polar: "#dde4ee",
  acidic: "#f0e2d6",
  basic: "#e7dcea",
};

export const CHEM_LABEL: Record<Exclude<Chem, "stop">, string> = {
  nonpolar: "non-polar",
  polar: "polar",
  acidic: "acidic",
  basic: "basic",
};
