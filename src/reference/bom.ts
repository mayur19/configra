// Reference BOM evaluator: SPEC section 4, read top to bottom.

import { evalExpr, EvalError, ruleHolds } from "../model/eval.js";
import { CBomItem, Model, UNASSIGNED } from "../model/model.js";

export type BomErrorCode =
  | "E_INVALID_CONFIG" | "E_NEG_QTY" | "E_KIND_CLASH" | "E_PACK_CLASH" | "E_DIV_ZERO_RUNTIME";

export class BomError extends Error {
  constructor(readonly code: BomErrorCode, message: string) {
    super(`${code}: ${message}`);
    this.name = "BomError";
  }
}

export interface BomLine {
  part: string;
  kind: "part" | "assembly";
  qty: number;
}

interface Acc {
  kind: "part" | "assembly";
  qty: number;
  pack: number | undefined;
}

export function referenceBom(model: Model, assign: ArrayLike<number>): BomLine[] {
  for (let o = 0; o < model.options.length; o++) {
    if ((assign[o] as number) === UNASSIGNED) {
      throw new BomError("E_INVALID_CONFIG", `option ${model.options[o]!.name} has no value`);
    }
  }
  for (const r of model.rules) {
    if (!ruleHolds(r.expr, model, assign)) throw new BomError("E_INVALID_CONFIG", `rule ${r.name} is violated`);
  }

  const acc = new Map<string, Acc>();
  const num = (item: CBomItem, what: "qty" | "when"): number => {
    try {
      return evalExpr(what === "qty" ? item.qty : item.when!, model, assign);
    } catch (err) {
      if (err instanceof EvalError && err.code === "E_DIV_ZERO_RUNTIME") {
        throw new BomError("E_DIV_ZERO_RUNTIME", `division by zero in ${what} of ${item.number}`);
      }
      throw err;
    }
  };

  const walk = (items: readonly CBomItem[], mult: number): void => {
    for (const item of items) {
      if (item.when && !num(item, "when")) continue;
      const q = num(item, "qty");
      if (q < 0) throw new BomError("E_NEG_QTY", `${item.number} has quantity ${q}`);
      const eff = q * mult;
      if (eff === 0) continue;
      const prev = acc.get(item.number);
      if (prev === undefined) {
        acc.set(item.number, { kind: item.kind, qty: eff, pack: item.pack });
      } else {
        if (prev.kind !== item.kind) throw new BomError("E_KIND_CLASH", `${item.number} is both a part and an assembly`);
        if (prev.pack !== item.pack) throw new BomError("E_PACK_CLASH", `${item.number} has different pack sizes`);
        prev.qty += eff;
      }
      if (item.kind === "assembly") walk(item.children, eff);
    }
  };
  walk(model.bom, 1);

  const lines: BomLine[] = [];
  for (const [part, a] of acc) {
    const qty = a.pack ? Math.ceil(a.qty / a.pack) * a.pack : a.qty;
    lines.push({ part, kind: a.kind, qty });
  }
  lines.sort((x, y) => Buffer.compare(Buffer.from(x.part, "utf8"), Buffer.from(y.part, "utf8")));
  return lines;
}

/** The canonical text form; the BOM bar compares these byte for byte. */
export function formatBom(lines: readonly BomLine[]): string {
  return lines.map((l) => `${l.part} ${l.qty}\n`).join("");
}
