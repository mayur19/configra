// The BOM bar (SPEC 4): the engine's canonical BOM text must equal the
// reference evaluator's byte for byte, on hand-worked fixtures and on every
// witness configuration of the generated sets.

import { compileBom, CompiledBom } from "../bom/bom.js";
import { generate, sha256, Tier } from "../gen/generate.js";
import { Family } from "../gen/words.js";
import { Model } from "../model/model.js";
import { BomError, formatBom, referenceBom } from "../reference/bom.js";
import { intArg, parseArgs } from "../util/args.js";
import { loadBomFixtures } from "./fixtures.js";
import { line, recordFailure, say, Tally, tally, writeReport } from "./report.js";

const FAMILIES: Family[] = ["pump", "truck", "building"];

type Outcome = { text: string } | { error: string };

function outcome(run: () => string): Outcome {
  try {
    return { text: run() };
  } catch (err) {
    if (err instanceof BomError) return { error: err.code };
    throw err;
  }
}

function same(a: Outcome, b: Outcome): boolean {
  return "text" in a ? "text" in b && a.text === b.text : "error" in b && a.error === b.error;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const seed = intArg(args, "seed", 1);
  const sets = intArg(args, "sets", 30);
  const quick = args.get("quick") === "true";
  const t0 = performance.now();

  const fixtures = tally();
  let referenceSelfCheck = 0;
  const fxs = loadBomFixtures();
  for (const fx of fxs) {
    const want: Outcome = fx.expected !== undefined ? { text: fx.expected } : { error: fx.error! };
    if (same(outcome(() => formatBom(referenceBom(fx.model, fx.assign))), want)) referenceSelfCheck++;
    fixtures.total++;
    try {
      const engine = compileBom(fx.model);
      if (same(outcome(() => formatBom(engine.evaluate(fx.assign))), want)) fixtures.pass++;
    } catch (err) {
      recordFailure(fixtures, err);
    }
  }

  const generated = new Map<string, Tally>();
  const runSet = (label: string, model: Model, witnesses: number[][], expected: string[]): void => {
    const t = generated.get(label) ?? tally();
    generated.set(label, t);
    let engine: CompiledBom | undefined;
    let engineErr: unknown;
    try {
      engine = compileBom(model);
    } catch (err) {
      engineErr = err;
    }
    witnesses.forEach((w, k) => {
      t.total++;
      const ref = formatBom(referenceBom(model, w));
      if (sha256(ref) !== expected[k]) throw new Error(`${label}: reference BOM drifted from the manifest for witness ${k}`);
      if (!engine) {
        recordFailure(t, engineErr);
        return;
      }
      try {
        if (formatBom(engine.evaluate(w)) === ref) t.pass++;
      } catch (err) {
        recordFailure(t, err);
      }
    });
  };

  const toIdx = (model: Model, w: string[][]): number[][] =>
    w.map((row) => row.map((val, o) => model.options[o]!.values.indexOf(val)));
  for (let i = 0; i < sets; i++) {
    const g = generate({ family: FAMILIES[i % 3]!, tier: "tiny", seed: seed + i });
    runSet("tiny", g.model, toIdx(g.model, g.manifest.witnesses), g.manifest.bom.map((b) => b.sha256));
  }
  for (const tier of (quick ? ["dev"] : ["dev", "large", "stress"]) as Tier[]) {
    for (const family of FAMILIES) {
      const g = generate({ family, tier, seed });
      runSet(tier, g.model, toIdx(g.model, g.manifest.witnesses), g.manifest.bom.map((b) => b.sha256));
    }
  }

  say(`bom  seed=${seed}  (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  say(`reference self-check on fixtures: ${referenceSelfCheck} / ${fxs.length}`);
  say(line("hand-worked fixtures", fixtures));
  for (const [label, t] of generated) say(line(`${label} tier, witness BOMs`, t));
  const all = [fixtures, ...generated.values()];
  const pass = all.reduce((s, t) => s + t.pass, 0);
  const total = all.reduce((s, t) => s + t.total, 0);
  say(`TOTAL ${pass} / ${total}`);
  writeReport("out/bom.json", { seed, referenceSelfCheck, fixtures, generated: Object.fromEntries(generated), pass, total });
}

main();
