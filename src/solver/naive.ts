// A deliberately simple engine for tiny rule sets: forward checking only.
// A value is hidden when some rule whose options are all assigned (counting
// the value being tested) is false. It does not look further ahead, so it
// shows values that lead nowhere; the conformance runner measures how often.

import { ruleHolds } from "../model/eval.js";
import { Choice, Model, UNASSIGNED } from "../model/model.js";
import { notImplemented } from "../util/notimpl.js";
import { Engine, Explanation } from "./engine.js";

export const NAIVE_MAX_OPTIONS = 64;

export class NaiveEngine implements Engine {
  readonly name = "naive";

  constructor(private readonly model: Model) {
    if (model.options.length > NAIVE_MAX_OPTIONS) {
      notImplemented("CF-301", `rule sets above ${NAIVE_MAX_OPTIONS} options (needs the real propagator)`);
    }
  }

  availability(choices: readonly Choice[]): boolean[][] {
    const m = this.model;
    const assign = new Int32Array(m.options.length).fill(UNASSIGNED);
    for (const c of choices) assign[c.option] = c.value;
    return m.options.map((opt) => {
      const saved = assign[opt.index] as number;
      const out = opt.values.map((_, v) => {
        assign[opt.index] = v;
        return m.rules.every((r) => !r.vars.every((x) => (assign[x] as number) !== UNASSIGNED) || ruleHolds(r.expr, m, assign));
      });
      assign[opt.index] = saved;
      return out;
    });
  }

  explain(_choices: readonly Choice[], _target: Choice): Explanation | null {
    return notImplemented("CF-401", "minimal explanations");
  }
}
