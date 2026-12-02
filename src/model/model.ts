// The compiled form of a rule file. Values are referred to by their index in
// the option's domain everywhere; `num` maps an index to the number the
// expression evaluator works with (the integer itself for int options, 0/1
// for bools, the index for enums).

import { Pos } from "../lang/errors.js";

export type OptionKind = "bool" | "enum" | "int";

export interface OptionDef {
  index: number;
  name: string;
  label?: string;
  kind: OptionKind;
  /** Display form of each domain value. */
  values: string[];
  /** Number used by the evaluator for each domain value. */
  num: number[];
  pos: Pos;
}

export type ValType = "bool" | "int" | { enumOf: string };

export type CExpr =
  | { k: "const"; v: number }
  | { k: "var"; o: number }
  | { k: "not"; a: CExpr }
  | { k: "neg"; a: CExpr }
  | { k: "and" | "or" | "imp" | "iff"; a: CExpr; b: CExpr }
  | { k: "cmp"; op: "==" | "!=" | "<" | "<=" | ">" | ">="; a: CExpr; b: CExpr }
  | { k: "inset"; a: CExpr; set: ReadonlySet<number>; neg: boolean }
  | { k: "inrange"; a: CExpr; lo: number; hi: number; neg: boolean }
  | { k: "add" | "sub" | "mul" | "div"; a: CExpr; b: CExpr }
  | { k: "count"; args: CExpr[] };

export interface RuleDef {
  index: number;
  name: string;
  expr: CExpr;
  /** Options the rule mentions, ascending, no duplicates. */
  vars: number[];
  message?: string;
  text: string;
  pos: Pos;
}

export interface DefaultDef {
  option: number;
  value: number;
}

export interface GroupDef {
  title: string;
  members: number[];
}

export interface CBomItem {
  kind: "part" | "assembly";
  number: string;
  qty: CExpr;
  when?: CExpr;
  pack?: number;
  children: CBomItem[];
  pos: Pos;
}

export type CPrim =
  | { kind: "box"; size: [CExpr, CExpr, CExpr]; at: [CExpr, CExpr, CExpr]; color: string }
  | {
      kind: "cylinder";
      radius: CExpr;
      length: CExpr;
      at: [CExpr, CExpr, CExpr];
      axis: "x" | "y" | "z";
      color: string;
    };

export interface CShape {
  name: string;
  when?: CExpr;
  prims: CPrim[];
}

export interface Model {
  product: string;
  version: number;
  options: OptionDef[];
  rules: RuleDef[];
  defaults: DefaultDef[];
  groups: GroupDef[];
  bom: CBomItem[];
  shapes: CShape[];
  optionIndex: ReadonlyMap<string, number>;
  ruleIndex: ReadonlyMap<string, number>;
}

/** A user choice: option index and value index. */
export interface Choice {
  option: number;
  value: number;
}

export const UNASSIGNED = -1;

export function searchSpaceSize(model: Model): number {
  let size = 1;
  for (const o of model.options) {
    size *= o.values.length;
    if (!Number.isFinite(size)) return Infinity;
  }
  return size;
}
