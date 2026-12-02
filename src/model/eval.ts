// Evaluates compiled expressions against a full or partial assignment.
// Assignments are arrays of domain indices; UNASSIGNED (-1) means not set.

import { CExpr, Model } from "./model.js";

export class EvalError extends Error {
  constructor(readonly code: "E_DIV_ZERO_RUNTIME" | "E_UNASSIGNED", message: string) {
    super(message);
    this.name = "EvalError";
  }
}

/**
 * Evaluates to a number (bools are 0/1). Throws EvalError on division by
 * zero or on reading an unassigned option.
 */
export function evalExpr(e: CExpr, model: Model, assign: ArrayLike<number>): number {
  switch (e.k) {
    case "const":
      return e.v;
    case "var": {
      const idx = assign[e.o] as number;
      if (idx < 0) throw new EvalError("E_UNASSIGNED", `option ${model.options[e.o]?.name} is not assigned`);
      return model.options[e.o]!.num[idx] as number;
    }
    case "not":
      return evalExpr(e.a, model, assign) ? 0 : 1;
    case "neg":
      return -evalExpr(e.a, model, assign);
    case "and":
      return evalExpr(e.a, model, assign) && evalExpr(e.b, model, assign) ? 1 : 0;
    case "or":
      return evalExpr(e.a, model, assign) || evalExpr(e.b, model, assign) ? 1 : 0;
    case "imp":
      return !evalExpr(e.a, model, assign) || evalExpr(e.b, model, assign) ? 1 : 0;
    case "iff":
      return (evalExpr(e.a, model, assign) ? 1 : 0) === (evalExpr(e.b, model, assign) ? 1 : 0) ? 1 : 0;
    case "cmp": {
      const a = evalExpr(e.a, model, assign);
      const b = evalExpr(e.b, model, assign);
      switch (e.op) {
        case "==": return a === b ? 1 : 0;
        case "!=": return a !== b ? 1 : 0;
        case "<": return a < b ? 1 : 0;
        case "<=": return a <= b ? 1 : 0;
        case ">": return a > b ? 1 : 0;
        case ">=": return a >= b ? 1 : 0;
      }
      return 0;
    }
    case "inset": {
      const hit = e.set.has(evalExpr(e.a, model, assign));
      return hit !== e.neg ? 1 : 0;
    }
    case "inrange": {
      const v = evalExpr(e.a, model, assign);
      const hit = v >= e.lo && v <= e.hi;
      return hit !== e.neg ? 1 : 0;
    }
    case "add":
      return evalExpr(e.a, model, assign) + evalExpr(e.b, model, assign);
    case "sub":
      return evalExpr(e.a, model, assign) - evalExpr(e.b, model, assign);
    case "mul":
      return evalExpr(e.a, model, assign) * evalExpr(e.b, model, assign);
    case "div": {
      const a = evalExpr(e.a, model, assign);
      const b = evalExpr(e.b, model, assign);
      if (b === 0) throw new EvalError("E_DIV_ZERO_RUNTIME", "division by zero");
      return Math.trunc(a / b);
    }
    case "count": {
      let n = 0;
      for (const arg of e.args) if (evalExpr(arg, model, assign)) n++;
      return n;
    }
  }
}

/** A rule holds if it evaluates true; division by zero makes it false (SPEC 1.2). */
export function ruleHolds(e: CExpr, model: Model, assign: ArrayLike<number>): boolean {
  try {
    return evalExpr(e, model, assign) !== 0;
  } catch (err) {
    if (err instanceof EvalError && err.code === "E_DIV_ZERO_RUNTIME") return false;
    throw err;
  }
}
