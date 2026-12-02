// Judges explanations against SPEC section 3 using the reference solver,
// looking only at the cited rules and choices.

import { Choice, Model, RuleDef, UNASSIGNED } from "../model/model.js";
import { satisfiable } from "../reference/brute.js";
import { Explanation } from "../solver/engine.js";

export interface Verdict {
  correct: boolean;
  minimal: boolean;
  reason: string;
}

export function checkExplanation(
  model: Model,
  choices: readonly Choice[],
  target: Choice,
  exp: Explanation,
): Verdict {
  const bad = (reason: string): Verdict => ({ correct: false, minimal: false, reason });

  const rules: RuleDef[] = [];
  const seenRules = new Set<string>();
  for (const name of exp.rules) {
    if (seenRules.has(name)) return bad(`rule ${name} is cited twice`);
    seenRules.add(name);
    const idx = model.ruleIndex.get(name);
    if (idx === undefined) return bad(`no rule named ${name}`);
    rules.push(model.rules[idx]!);
  }

  const cited: Choice[] = [];
  const seenChoices = new Set<string>();
  for (const name of exp.choices) {
    if (seenChoices.has(name)) return bad(`choice ${name} is cited twice`);
    seenChoices.add(name);
    const o = model.optionIndex.get(name);
    if (o === undefined) return bad(`no option named ${name}`);
    if (o === target.option) return bad(`the choice on ${name} itself cannot be cited`);
    const c = choices.find((x) => x.option === o);
    if (c === undefined) return bad(`${name} has not been chosen`);
    cited.push(c);
  }

  const solvable = (keepRules: RuleDef[], keepChoices: Choice[]): boolean => {
    const fixed = new Int32Array(model.options.length).fill(UNASSIGNED);
    for (const c of keepChoices) fixed[c.option] = c.value;
    fixed[target.option] = target.value;
    const options = [target.option, ...keepChoices.map((c) => c.option)];
    return satisfiable(model, fixed, { rules: keepRules, options });
  };

  if (solvable(rules, cited)) {
    return bad("the cited rules and choices still allow the value");
  }
  for (let i = 0; i < rules.length; i++) {
    if (!solvable(rules.filter((_, j) => j !== i), cited)) {
      return { correct: true, minimal: false, reason: `rule ${rules[i]!.name} is not needed` };
    }
  }
  for (let i = 0; i < cited.length; i++) {
    if (!solvable(rules, cited.filter((_, j) => j !== i))) {
      return { correct: true, minimal: false, reason: `choice ${model.options[cited[i]!.option]!.name} is not needed` };
    }
  }
  return { correct: true, minimal: true, reason: "ok" };
}
