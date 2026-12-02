// Resolves names and checks types (SPEC 1.2, 1.3), producing a Model.

import { BomItem, Expr, Literal, Prim, RuleFile, SetLit, TypeDecl, Vec3 } from "../lang/ast.js";
import { CompileError, Pos } from "../lang/errors.js";
import { parse } from "../lang/parser.js";
import {
  CBomItem, CExpr, CPrim, CShape, DefaultDef, GroupDef, Model, OptionDef, RuleDef, ValType,
} from "./model.js";

/** Largest int domain we accept; bigger ones should be split by the author. */
export const MAX_INT_DOMAIN = 1_000_000;

export function compileSource(src: string): Model {
  return compile(parse(src));
}

type Ctx = "rule" | "qty";

interface Typed {
  e: CExpr;
  t: ValType;
}

/** An identifier that is not an option; only meaningful as an enum value. */
interface Pending {
  enumLit: string;
  pos: Pos;
}

const DEFAULT_COLOR = "#8a8f96";

export function compile(file: RuleFile): Model {
  const options: OptionDef[] = [];
  const optionIndex = new Map<string, number>();
  const names = new Map<string, Pos>();

  const claim = (name: string, pos: Pos): void => {
    if (names.has(name)) {
      const prev = names.get(name)!;
      throw new CompileError("E_DUP_NAME", pos, `'${name}' is already declared at ${prev.line}:${prev.col}`);
    }
    names.set(name, pos);
  };

  for (const d of file.decls) {
    if (d.kind !== "option") continue;
    claim(d.name, d.pos);
    const def = buildOption(options.length, d.name, d.type, d.pos);
    if (d.label !== undefined) def.label = d.label;
    optionIndex.set(d.name, options.length);
    options.push(def);
  }

  const c = new Checker(options, optionIndex);
  const rules: RuleDef[] = [];
  const ruleIndex = new Map<string, number>();
  const defaults: DefaultDef[] = [];
  const groups: GroupDef[] = [];
  const bom: CBomItem[] = [];
  const shapes: CShape[] = [];
  let sawBom = false;

  for (const d of file.decls) {
    switch (d.kind) {
      case "option":
        break;
      case "rule": {
        claim(d.name, d.pos);
        const e = c.boolExpr(d.body, "rule");
        const rule: RuleDef = {
          index: rules.length, name: d.name, expr: e, vars: varsOf(e), text: d.text, pos: d.pos,
        };
        if (d.message !== undefined) rule.message = d.message;
        ruleIndex.set(d.name, rules.length);
        rules.push(rule);
        break;
      }
      case "default": {
        const o = c.option(d.option, d.pos);
        if (defaults.some((x) => x.option === o)) {
          throw new CompileError("E_DUP_NAME", d.pos, `option '${d.option}' already has a default`);
        }
        defaults.push({ option: o, value: c.literalIndex(o, d.value) });
        break;
      }
      case "group": {
        claim(d.title, d.pos);
        groups.push({ title: d.title, members: d.members.map((m) => c.option(m.name, m.pos)) });
        break;
      }
      case "bom":
        if (sawBom) throw new CompileError("E_DUP_NAME", d.pos, "only one bom block is allowed");
        sawBom = true;
        for (const item of d.items) bom.push(c.bomItem(item));
        break;
      case "shape": {
        claim(d.name, d.pos);
        const s: CShape = { name: d.name, prims: d.prims.map((p) => c.prim(p)) };
        if (d.when) s.when = c.boolExpr(d.when, "qty");
        shapes.push(s);
        break;
      }
    }
  }

  return {
    product: file.product, version: file.version, options, rules, defaults, groups, bom, shapes,
    optionIndex, ruleIndex,
  };
}

function buildOption(index: number, name: string, type: TypeDecl, pos: Pos): OptionDef {
  if (type.kind === "bool") {
    return { index, name, kind: "bool", values: ["false", "true"], num: [0, 1], pos };
  }
  if (type.kind === "enum") {
    const seen = new Set<string>();
    for (const v of type.values) {
      if (seen.has(v.name)) throw new CompileError("E_DUP_NAME", v.pos, `enum value '${v.name}' appears twice`);
      seen.add(v.name);
    }
    const values = type.values.map((v) => v.name);
    return { index, name, kind: "enum", values, num: values.map((_, i) => i), pos };
  }
  if (type.step <= 0 || type.lo > type.hi) {
    throw new CompileError("E_EMPTY_DOMAIN", pos, `int ${type.lo}..${type.hi} step ${type.step} has no values`);
  }
  const count = Math.floor((type.hi - type.lo) / type.step) + 1;
  if (count > MAX_INT_DOMAIN) {
    throw new CompileError("E_EMPTY_DOMAIN", pos, `int domain has ${count} values, the limit is ${MAX_INT_DOMAIN}`);
  }
  const num: number[] = new Array(count);
  for (let i = 0; i < count; i++) num[i] = type.lo + i * type.step;
  return { index, name, kind: "int", values: num.map(String), num, pos };
}

class Checker {
  constructor(
    private readonly options: OptionDef[],
    private readonly optionIndex: Map<string, number>,
  ) {}

  option(name: string, pos: Pos): number {
    const o = this.optionIndex.get(name);
    if (o === undefined) throw new CompileError("E_UNKNOWN_NAME", pos, `no option named '${name}'`);
    return o;
  }

  literalIndex(o: number, lit: Literal): number {
    const opt = this.options[o]!;
    let idx = -1;
    if (opt.kind === "bool" && lit.kind === "bool") idx = lit.value ? 1 : 0;
    else if (opt.kind === "enum" && lit.kind === "name") idx = opt.values.indexOf(lit.name);
    else if (opt.kind === "int" && lit.kind === "int") idx = opt.num.indexOf(lit.value);
    else throw new CompileError("E_TYPE", lit.pos, `value does not match the type of '${opt.name}'`);
    if (idx < 0) throw new CompileError("E_DOMAIN", lit.pos, `value is not in the domain of '${opt.name}'`);
    return idx;
  }

  boolExpr(x: Expr, ctx: Ctx): CExpr {
    const r = this.typed(x, ctx);
    if (r.t !== "bool") throw new CompileError("E_TYPE", x.pos, `expected a true/false expression, found ${show(r.t)}`);
    return r.e;
  }

  intExpr(x: Expr, ctx: Ctx): CExpr {
    const r = this.typed(x, ctx);
    if (r.t === "int") return r.e;
    if (r.t === "bool" && ctx === "qty") return r.e;
    throw new CompileError("E_TYPE", x.pos, `expected a number, found ${show(r.t)}`);
  }

  private typed(x: Expr, ctx: Ctx): Typed {
    const r = this.typedOrPending(x, ctx);
    if ("enumLit" in r) throw new CompileError("E_UNKNOWN_NAME", r.pos, `no option named '${r.enumLit}'`);
    return r;
  }

  private typedOrPending(x: Expr, ctx: Ctx): Typed | Pending {
    switch (x.kind) {
      case "int":
        return { e: { k: "const", v: x.value }, t: "int" };
      case "bool":
        return { e: { k: "const", v: x.value ? 1 : 0 }, t: "bool" };
      case "name": {
        const o = this.optionIndex.get(x.name);
        if (o === undefined) return { enumLit: x.name, pos: x.pos };
        const opt = this.options[o]!;
        const t: ValType = opt.kind === "enum" ? { enumOf: opt.values.join("\u0000") } : opt.kind;
        return { e: { k: "var", o }, t };
      }
      case "neg":
        return { e: { k: "neg", a: this.intExpr(x.arg, ctx) }, t: "int" };
      case "not":
        return { e: { k: "not", a: this.boolExpr(x.arg, ctx) }, t: "bool" };
      case "count":
        return { e: { k: "count", args: x.args.map((a) => this.boolExpr(a, ctx)) }, t: "int" };
      case "in":
        return this.inExpr(x.arg, x.set, x.negated, ctx);
      case "bin":
        return this.binExpr(x, ctx);
    }
  }

  private binExpr(x: Extract<Expr, { kind: "bin" }>, ctx: Ctx): Typed {
    switch (x.op) {
      case "->": case "<->": case "and": case "or": {
        const k = x.op === "->" ? "imp" : x.op === "<->" ? "iff" : x.op;
        return { e: { k, a: this.boolExpr(x.left, ctx), b: this.boolExpr(x.right, ctx) }, t: "bool" };
      }
      case "+": case "-": case "*": case "/": {
        const a = this.intExpr(x.left, ctx);
        const b = this.intExpr(x.right, ctx);
        if (x.op === "*" && ctx === "rule" && a.k !== "const" && b.k !== "const") {
          throw new CompileError("E_NONLINEAR", x.pos, "in a rule, '*' needs a constant on one side");
        }
        if (x.op === "/" && b.k === "const" && b.v === 0) {
          throw new CompileError("E_DIV_ZERO", x.pos, "division by zero");
        }
        const k = x.op === "+" ? "add" : x.op === "-" ? "sub" : x.op === "*" ? "mul" : "div";
        return { e: { k, a, b }, t: "int" };
      }
      default:
        return this.compare(x, ctx);
    }
  }

  private compare(x: Extract<Expr, { kind: "bin" }>, ctx: Ctx): Typed {
    const op = x.op as "==" | "!=" | "<" | "<=" | ">" | ">=";
    const l = this.typedOrPending(x.left, ctx);
    const r = this.typedOrPending(x.right, ctx);
    if ("enumLit" in l && "enumLit" in r) {
      throw new CompileError("E_UNKNOWN_NAME", l.pos, `no option named '${l.enumLit}'`);
    }
    const a = "enumLit" in l ? this.enumConst(l, r as Typed) : l;
    const b = "enumLit" in r ? this.enumConst(r, l as Typed) : r;
    const ordered = op !== "==" && op !== "!=";
    if (ordered) {
      if (a.t !== "int" || b.t !== "int") {
        throw new CompileError("E_TYPE", x.pos, `'${op}' compares numbers only`);
      }
    } else if (!sameType(a.t, b.t)) {
      throw new CompileError("E_TYPE", x.pos, `cannot compare ${show(a.t)} with ${show(b.t)}`);
    }
    return { e: { k: "cmp", op, a: a.e, b: b.e }, t: "bool" };
  }

  private enumConst(lit: Pending, other: Typed): Typed {
    if (typeof other.t !== "object") {
      throw new CompileError("E_UNKNOWN_NAME", lit.pos, `no option named '${lit.enumLit}'`);
    }
    const domain = other.t.enumOf.split("\u0000");
    const idx = domain.indexOf(lit.enumLit);
    if (idx < 0) throw new CompileError("E_DOMAIN", lit.pos, `'${lit.enumLit}' is not one of ${domain.join(", ")}`);
    return { e: { k: "const", v: idx }, t: other.t };
  }

  private inExpr(arg: Expr, set: SetLit, neg: boolean, ctx: Ctx): Typed {
    const a = this.typed(arg, ctx);
    if (set.kind === "range") {
      if (a.t !== "int") throw new CompileError("E_TYPE", set.pos, "a range only applies to numbers");
      if (set.lo > set.hi) throw new CompileError("E_EMPTY_DOMAIN", set.pos, "empty range");
      return { e: { k: "inrange", a: a.e, lo: set.lo, hi: set.hi, neg }, t: "bool" };
    }
    const values = new Set<number>();
    for (const item of set.items) {
      if (typeof a.t === "object") {
        if (item.kind !== "name") throw new CompileError("E_TYPE", item.pos, "expected an enum value");
        const idx = a.t.enumOf.split("\u0000").indexOf(item.name);
        if (idx < 0) throw new CompileError("E_DOMAIN", item.pos, `'${item.name}' is not a value of this option`);
        values.add(idx);
      } else if (a.t === "int") {
        if (item.kind !== "int") throw new CompileError("E_TYPE", item.pos, "expected a number");
        values.add(item.value);
      } else {
        if (item.kind !== "bool") throw new CompileError("E_TYPE", item.pos, "expected true or false");
        values.add(item.value ? 1 : 0);
      }
    }
    return { e: { k: "inset", a: a.e, set: values, neg }, t: "bool" };
  }

  bomItem(item: BomItem): CBomItem {
    const out: CBomItem = {
      kind: item.kind, number: item.number, qty: this.intExpr(item.qty, "qty"),
      children: item.children.map((ch) => this.bomItem(ch)), pos: item.pos,
    };
    if (item.when) out.when = this.boolExpr(item.when, "qty");
    if (item.pack !== undefined) out.pack = item.pack;
    return out;
  }

  prim(p: Prim): CPrim {
    const v = (vec: Vec3): [CExpr, CExpr, CExpr] => [
      this.intExpr(vec[0], "qty"), this.intExpr(vec[1], "qty"), this.intExpr(vec[2], "qty"),
    ];
    if (p.kind === "box") return { kind: "box", size: v(p.size), at: v(p.at), color: p.color ?? DEFAULT_COLOR };
    return {
      kind: "cylinder", radius: this.intExpr(p.radius, "qty"), length: this.intExpr(p.length, "qty"),
      at: v(p.at), axis: p.axis, color: p.color ?? DEFAULT_COLOR,
    };
  }
}

function sameType(a: ValType, b: ValType): boolean {
  if (typeof a === "object" && typeof b === "object") return a.enumOf === b.enumOf;
  return a === b;
}

function show(t: ValType): string {
  if (typeof t === "object") return `enum {${t.enumOf.split("\u0000").join(", ")}}`;
  return t === "bool" ? "true/false" : "number";
}

/** Options mentioned by an expression, ascending. */
export function varsOf(e: CExpr): number[] {
  const out = new Set<number>();
  const walk = (x: CExpr): void => {
    switch (x.k) {
      case "const": return;
      case "var": out.add(x.o); return;
      case "not": case "neg": case "inset": case "inrange": walk(x.a); return;
      case "count": x.args.forEach(walk); return;
      default: walk(x.a); walk(x.b);
    }
  };
  walk(e);
  return [...out].sort((p, q) => p - q);
}
