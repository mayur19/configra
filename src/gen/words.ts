// Vocabulary for generated product families. All names are made up.

export type Family = "pump" | "truck" | "building";

export interface FamilyInfo {
  product: string;
  prefix: string;
  modules: string[];
}

export const FAMILIES: Record<Family, FamilyInfo> = {
  pump: {
    product: "Hydrel C-Series centrifugal pump",
    prefix: "HYD",
    modules: ["impeller", "casing", "seal", "bearing", "coupling", "baseplate", "motor", "flange", "coating", "sensor", "drive", "valve"],
  },
  truck: {
    product: "Kestrun HX tractor unit",
    prefix: "KST",
    modules: ["cab", "chassis", "axle", "engine", "gearbox", "brake", "tank", "body", "hitch", "lighting", "seat", "tyre"],
  },
  building: {
    product: "Modulor site cabin system",
    prefix: "MDL",
    modules: ["unit", "wall", "roof", "floor", "window", "door", "stair", "hvac", "electrics", "plumbing", "facade", "insulation"],
  },
};

/** Enum attributes and the words their values are drawn from. */
export const ENUM_ATTRS: Record<string, string[]> = {
  material: ["cast_iron", "ductile", "bronze", "duplex", "ss304", "ss316", "aluminium", "composite", "polymer", "titanium", "carbon_steel", "galvanised"],
  finish: ["raw", "primed", "painted", "powder", "epoxy", "anodised", "zinc", "rubber_lined", "glass_lined", "ceramic"],
  variant: ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota", "kappa", "lambda"],
  rating: ["light", "standard", "medium", "heavy", "severe", "extreme", "marine", "arctic", "desert", "tropical"],
  mount: ["foot", "flange", "face", "wall", "ceiling", "skid", "frame", "rail", "pedestal", "bracket"],
  class: ["a", "b", "c", "d", "e", "f", "g", "h", "k", "m"],
  size: ["xs", "s", "m", "l", "xl", "xxl", "s2", "m2", "l2", "xl2"],
  colour: ["grey", "white", "black", "red", "blue", "green", "yellow", "orange", "silver", "sand"],
};

export interface IntAttr {
  lo: number;
  hi: number;
  step: number;
}

export const INT_ATTRS: Record<string, IntAttr> = {
  kw: { lo: 0, hi: 400, step: 5 },
  mm: { lo: 50, hi: 2000, step: 25 },
  count: { lo: 0, hi: 24, step: 1 },
  bar: { lo: 0, hi: 160, step: 4 },
  litres: { lo: 0, hi: 1200, step: 20 },
};

/** Small int domains for the tiny tier, so the reference can enumerate them. */
export const TINY_INT_ATTRS: Record<string, IntAttr> = {
  kw: { lo: 5, hi: 25, step: 5 },
  mm: { lo: 100, hi: 400, step: 100 },
  count: { lo: 0, hi: 4, step: 1 },
  bar: { lo: 8, hi: 24, step: 8 },
};

export const BOOL_ATTRS = ["guard", "heated", "certified", "remote", "spare_kit", "insulated", "sensor_pack", "export_crate"];

export const MESSAGES = [
  "This combination is not offered from the factory",
  "The selected parts are not rated for each other",
  "Engineering has not released this combination",
  "This variant needs a different mounting arrangement",
  "Not available with the chosen material",
  "Exceeds the rated load of the selected frame",
  "Requires the heavy-duty package",
  "Not certified for this combination",
];
