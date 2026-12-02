// The explanation bar (SPEC 3). Every explanation the engine returns is
// judged by src/explain/check.ts; the engine passes a case only with a
// correct and minimal answer, and must return null for available values.

import { checkExplanation } from "../explain/check.js";
import { generate, Tier } from "../gen/generate.js";
import { Family } from "../gen/words.js";
import { Choice, Model } from "../model/model.js";
import { referenceAvailability } from "../reference/brute.js";
import { createEngine, Engine, EngineKind } from "../solver/engine.js";
import { intArg, parseArgs } from "../util/args.js";
import { Rng } from "../util/rng.js";
import { loadExplainFixtures } from "./fixtures.js";
import { line, recordFailure, say, Tally, tally, writeReport } from "./report.js";

const FAMILIES: Family[] = ["pump", "truck", "building"];

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const kind = (args.get("engine") ?? "propagator") as EngineKind;
  const seed = intArg(args, "seed", 1);
  const sets = intArg(args, "sets", 60);
  const quick = args.get("quick") === "true";
  const t0 = performance.now();

  const fixtures = tally();
  for (const fx of loadExplainFixtures()) {
    fixtures.total++;
    const engine = tryEngine(fx.model, kind, fixtures);
    if (engine && judge(engine, fx.model, fx.choices, fx.target, fixtures)) fixtures.pass++;
  }

  const tiny = tally();
  for (let i = 0; i < sets; i++) {
    const g = generate({ family: FAMILIES[i % 3]!, tier: "tiny", seed: seed + i });
    const rng = new Rng(seed * 104729 + i);
    const model = g.model;
    let engine: Engine | undefined;
    let engineErr: unknown;
    try {
      engine = createEngine(model, kind);
    } catch (err) {
      engineErr = err;
    }
    // three states per set: empty, a few choices, most options chosen
    for (const frac of [0, 0.3, 0.7]) {
      const choices = randomState(model, rng, Math.floor(model.options.length * frac));
      const avail = referenceAvailability(model, choices);
      const dead: Choice[] = [];
      avail.forEach((row, o) => row.forEach((ok, v) => { if (!ok) dead.push({ option: o, value: v }); }));
      for (const target of rng.shuffled(dead).slice(0, 4)) {
        tiny.total++;
        if (!engine) {
          recordFailure(tiny, engineErr);
          continue;
        }
        if (judge(engine, model, choices, target, tiny)) tiny.pass++;
      }
    }
  }

  const planted = new Map<Tier, Tally>();
  for (const tier of (quick ? ["dev"] : ["dev", "large"]) as Tier[]) {
    const t = tally();
    for (const family of FAMILIES) {
      const g = generate({ family, tier, seed });
      let engine: Engine | undefined;
      let engineErr: unknown;
      try {
        engine = createEngine(g.model, kind);
      } catch (err) {
        engineErr = err;
      }
      for (const d of g.manifest.dead) {
        t.total++;
        if (!engine) {
          recordFailure(t, engineErr);
          continue;
        }
        const o = g.model.optionIndex.get(d.option)!;
        const target = { option: o, value: g.model.options[o]!.values.indexOf(d.value) };
        if (judge(engine, g.model, [], target, t)) t.pass++;
      }
    }
    planted.set(tier, t);
  }

  say(`explanations  engine=${kind}  seed=${seed}  (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  say(line("hand-worked fixtures", fixtures));
  say(line("tiny tier, unavailable values", tiny));
  for (const [tier, t] of planted) say(line(`${tier} tier, planted dead values`, t));
  const all = [fixtures, tiny, ...planted.values()];
  const pass = all.reduce((s, t) => s + t.pass, 0);
  const total = all.reduce((s, t) => s + t.total, 0);
  say(`TOTAL ${pass} / ${total}`);
  writeReport(`out/explain-${kind}.json`, { engine: kind, seed, fixtures, tiny, planted: Object.fromEntries(planted), pass, total });
}

function tryEngine(model: Model, kind: EngineKind, t: Tally): Engine | undefined {
  try {
    return createEngine(model, kind);
  } catch (err) {
    recordFailure(t, err);
    return undefined;
  }
}

function judge(engine: Engine, model: Model, choices: Choice[], target: Choice, t: Tally): boolean {
  try {
    const exp = engine.explain(choices, target);
    if (exp === null) return false;
    const v = checkExplanation(model, choices, target, exp);
    return v.correct && v.minimal;
  } catch (err) {
    recordFailure(t, err);
    return false;
  }
}

/** Random consistent choices, picking only values the reference offers. */
export function randomState(model: Model, rng: Rng, count: number): Choice[] {
  let choices: Choice[] = [];
  for (const o of rng.shuffled(model.options.map((x) => x.index)).slice(0, count)) {
    const avail = referenceAvailability(model, choices)[o]!;
    const vals = avail.map((ok, v) => (ok ? v : -1)).filter((v) => v >= 0);
    choices = [...choices, { option: o, value: rng.pick(vals) }];
  }
  return choices;
}

main();
