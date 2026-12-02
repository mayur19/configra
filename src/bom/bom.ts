// The production BOM engine: compiled once per model, evaluated per
// configuration, with explosion caching and structured output (assembly
// tree, roll-ups, where-used). Its flat output must match the reference
// evaluator byte for byte (SPEC 4).

import { Model } from "../model/model.js";
import { BomLine } from "../reference/bom.js";
import { notImplemented } from "../util/notimpl.js";

export interface CompiledBom {
  evaluate(assign: ArrayLike<number>): BomLine[];
}

export function compileBom(_model: Model): CompiledBom {
  return notImplemented("CF-501", "the BOM engine");
}
