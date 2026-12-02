// The slow, obviously correct solver the runners judge the engine against.
// It enumerates configurations depth-first and checks each rule as soon as
// every option it mentions has a value. It must stay simple: no clever
// pruning, no shared code with the engine beyond the model and evaluator.

import { ruleHolds } from "../model/eval.js";
import { Choice, Model, RuleDef, UNASSIGNED } from "../model/model.js";

/** Search nodes one call may visit before giving up. */
export const REFERENCE_NODE_CAP = 50_000_000;

export class TooLargeForReference extends Error {
  constructor(nodes: number) {
    super(`reference search gave up after ${nodes} nodes; use a smaller rule set`);
    this.name = "TooLargeForReference";
  }
}

export interface SearchScope {
  /** Rules to respect; all rules when omitted. */
  rules?: readonly RuleDef[];
  /** Options to enumerate; when omitted, every option. */
  options?: readonly number[];
}

/**
 * Is there an assignment of the scoped options that agrees with `fixed`
 * (one entry per option, UNASSIGNED where free) and satisfies the scoped
 * rules? Options outside the scope are ignored entirely.
 */
export function satisfiable(model: Model, fixed: ArrayLike<number>, scope: SearchScope = {}): boolean {
  const rules = scope.rules ?? model.rules;
  const order = scope.options ? [...scope.options] : model.options.map((o) => o.index);
  const inScope = new Set(order);
  for (const r of rules) {
    for (const v of r.vars) {
      if (!inScope.has(v)) {
        order.push(v);
        inScope.add(v);
      }
    }
  }

  // Rules are checked at the depth where their last option gets a value.
  const depthOf = new Map<number, number>();
  order.forEach((o, d) => depthOf.set(o, d));
  const checkAt: RuleDef[][] = order.map(() => []);
  const assign = new Int32Array(model.options.length).fill(UNASSIGNED);
  for (const r of rules) {
    if (r.vars.length === 0) {
      if (!ruleHolds(r.expr, model, assign)) return false;
      continue;
    }
    let last = 0;
    for (const v of r.vars) last = Math.max(last, depthOf.get(v)!);
    checkAt[last]!.push(r);
  }

  let nodes = 0;
  const dfs = (d: number): boolean => {
    if (d === order.length) return true;
    const o = order[d]!;
    const f = fixed[o] as number;
    const size = model.options[o]!.values.length;
    for (let v = 0; v < size; v++) {
      if (f !== UNASSIGNED && v !== f) continue;
      if (++nodes > REFERENCE_NODE_CAP) throw new TooLargeForReference(nodes);
      assign[o] = v;
      let ok = true;
      for (const r of checkAt[d]!) {
        if (!ruleHolds(r.expr, model, assign)) {
          ok = false;
          break;
        }
      }
      if (ok && dfs(d + 1)) return true;
    }
    assign[o] = UNASSIGNED;
    return false;
  };
  return dfs(0);
}

export function fixedFrom(model: Model, choices: readonly Choice[]): Int32Array {
  const fixed = new Int32Array(model.options.length).fill(UNASSIGNED);
  for (const c of choices) fixed[c.option] = c.value;
  return fixed;
}

/** True when some valid configuration agrees with every choice. */
export function consistent(model: Model, choices: readonly Choice[]): boolean {
  return satisfiable(model, fixedFrom(model, choices));
}

/**
 * Availability per SPEC 2.1: avail[o][v] is true exactly when a valid
 * configuration agrees with the choices (minus any choice on o itself) and
 * has o = v. Asks the literal question once per value.
 */
export function referenceAvailability(model: Model, choices: readonly Choice[]): boolean[][] {
  return model.options.map((opt) => {
    const others = choices.filter((c) => c.option !== opt.index);
    const fixed = fixedFrom(model, others);
    return opt.values.map((_, v) => {
      fixed[opt.index] = v;
      return satisfiable(model, fixed);
    });
  });
}
