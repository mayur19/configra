// The exactness bar (SPEC 2.1, 6). Tiny tier: every state of seeded choice
// scripts is compared with the brute-force reference, value by value.
// Dev/large tiers: witness values must be available and planted dead values
// unavailable, in the empty session and along witness prefixes.

import { generate, Generated, Tier } from "../gen/generate.js";
import { Family } from "../gen/words.js";
import { Choice } from "../model/model.js";
import { referenceAvailability } from "../reference/brute.js";
import { createEngine, Engine, EngineKind } from "../solver/engine.js";
import { intArg, parseArgs } from "../util/args.js";
import { Rng } from "../util/rng.js";
import { line, recordFailure, say, Tally, tally, writeReport } from "./report.js";

const FAMILIES: Family[] = ["pump", "truck", "building"];

interface Mismatch {
  set: string;
  state: number;
  shownButDead: number;
  hiddenButPossible: number;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const kind = (args.get("engine") ?? "propagator") as EngineKind;
  const seed = intArg(args, "seed", 1);
  const sets = intArg(args, "sets", 150);
  const scripts = intArg(args, "scripts", 3);
  const quick = args.get("quick") === "true";
  const t0 = performance.now();

  const tiny = tally();
  const mismatches: Mismatch[] = [];
  for (let i = 0; i < sets; i++) {
    const family = FAMILIES[i % 3]!;
    const g = generate({ family, tier: "tiny", seed: seed + i });
    runTinySet(g, `${family}-tiny-${seed + i}`, kind, scripts, new Rng(seed * 7919 + i), tiny, mismatches);
  }

  const truth = new Map<Tier, Tally>();
  const tiers: Tier[] = quick ? ["dev"] : ["dev", "large"];
  for (const tier of tiers) {
    const t = tally();
    for (const family of FAMILIES) runGroundTruth(generate({ family, tier, seed }), kind, t);
    truth.set(tier, t);
  }

  say(`conformance  engine=${kind}  seed=${seed}  (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  say(line("tiny tier, states vs reference", tiny));
  for (const [tier, t] of truth) say(line(`${tier} tier, ground-truth states`, t));
  const all = [tiny, ...truth.values()];
  const pass = all.reduce((s, t) => s + t.pass, 0);
  const total = all.reduce((s, t) => s + t.total, 0);
  say(`TOTAL ${pass} / ${total}`);
  if (mismatches.length > 0) {
    const dead = mismatches.reduce((s, m) => s + m.shownButDead, 0);
    const hidden = mismatches.reduce((s, m) => s + m.hiddenButPossible, 0);
    say(`wrong values: ${dead} shown but impossible, ${hidden} hidden but possible`);
  }
  writeReport(`out/conformance-${kind}.json`, {
    engine: kind, seed, tiny, truth: Object.fromEntries(truth), pass, total, mismatches: mismatches.slice(0, 200),
  });
}

function runTinySet(
  g: Generated, label: string, kind: EngineKind, scripts: number, rng: Rng, t: Tally, mismatches: Mismatch[],
): void {
  const model = g.model;
  let engine: Engine | undefined;
  let engineErr: unknown;
  try {
    engine = createEngine(model, kind);
  } catch (err) {
    engineErr = err;
  }
  let state = 0;
  const check = (choices: Choice[]): boolean[][] => {
    const want = referenceAvailability(model, choices);
    t.total++;
    state++;
    if (!engine) {
      recordFailure(t, engineErr);
      return want;
    }
    let got: boolean[][];
    try {
      got = engine.availability(choices);
    } catch (err) {
      recordFailure(t, err);
      return want;
    }
    let shownButDead = 0;
    let hiddenButPossible = 0;
    want.forEach((row, o) => row.forEach((w, v) => {
      const gv = got[o]?.[v];
      if (gv === true && !w) shownButDead++;
      if (gv !== true && w) hiddenButPossible++;
    }));
    if (shownButDead === 0 && hiddenButPossible === 0) t.pass++;
    else mismatches.push({ set: label, state, shownButDead, hiddenButPossible });
    return want;
  };

  for (let s = 0; s < scripts; s++) {
    let choices: Choice[] = [];
    let avail = check(choices);
    const steps = model.options.length + 3;
    for (let step = 0; step < steps; step++) {
      const roll = rng.below(10);
      if (roll < 1 && choices.length > 0) {
        // withdraw a choice
        const drop = rng.below(choices.length);
        choices = choices.filter((_, i) => i !== drop);
      } else if (roll < 3 && choices.length > 0) {
        // switch a choice to another value the user is offered
        const c = choices[rng.below(choices.length)]!;
        const alts = avail[c.option]!.map((ok, v) => (ok && v !== c.value ? v : -1)).filter((v) => v >= 0);
        if (alts.length === 0) continue;
        const nv = rng.pick(alts);
        choices = choices.map((x) => (x.option === c.option ? { option: x.option, value: nv } : x));
      } else {
        const open = model.options.filter((o) => !choices.some((c) => c.option === o.index));
        if (open.length === 0) break;
        const o = rng.pick(open);
        const vals = avail[o.index]!.map((ok, v) => (ok ? v : -1)).filter((v) => v >= 0);
        if (vals.length === 0) throw new Error(`${label}: no value offered for ${o.name}; reference or generator bug`);
        choices = [...choices, { option: o.index, value: rng.pick(vals) }];
      }
      avail = check(choices);
    }
  }
}

function runGroundTruth(g: Generated, kind: EngineKind, t: Tally): void {
  const model = g.model;
  const witness = g.manifest.witnesses.map((w) => w.map((val, o) => model.options[o]!.values.indexOf(val)));
  const dead = g.manifest.dead.map((d) => {
    const o = model.optionIndex.get(d.option)!;
    return { option: o, value: model.options[o]!.values.indexOf(d.value) };
  });
  let engine: Engine | undefined;
  let engineErr: unknown;
  try {
    engine = createEngine(model, kind);
  } catch (err) {
    engineErr = err;
  }
  const rng = new Rng(g.manifest.seed * 31 + model.options.length);
  const n = model.options.length;
  const prefixes = [0, 1, 10, Math.floor(n / 10), Math.floor(n / 2), n];
  for (let k = 0; k < witness.length; k++) {
    const order = rng.shuffled(model.options.map((o) => o.index));
    for (const len of prefixes) {
      t.total++;
      if (!engine) {
        recordFailure(t, engineErr);
        continue;
      }
      const choices = order.slice(0, len).map((o) => ({ option: o, value: witness[k]![o]! }));
      try {
        const got = engine.availability(choices);
        const witnessOk = witness[k]!.every((v, o) => got[o]?.[v] === true);
        const deadOk = dead.every((d) => got[d.option]?.[d.value] === false);
        if (witnessOk && deadOk) t.pass++;
      } catch (err) {
        recordFailure(t, err);
      }
    }
  }
}

main();
