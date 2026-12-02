import assert from "node:assert/strict";
import { test } from "node:test";
import { checkExplanation } from "../../src/explain/check.js";
import { generate } from "../../src/gen/generate.js";
import { referenceAvailability } from "../../src/reference/brute.js";

// Pinned so an accidental change to the generator is caught. If you change
// the generator on purpose, update these and say so in the commit.
const PINNED: Record<string, string> = {
  "pump-tiny-1": "b1b904224e628809a79cb6cef18df34aa8c0ed94ceef6c45af3b89af7a4ca1d2",
  "truck-tiny-7": "ad7d55077fb873c2f33f43b6368eafa5b278845c86c89bae241278402ecd1f09",
  "building-dev-1": "3e3a30f93fdf98078179c2e92fb453ab65eb2953d9d252f6b96ee99ecd11b861",
};

test("generation is deterministic and pinned", () => {
  for (const [label, sha] of Object.entries(PINNED)) {
    const [family, tier, seed] = label.split("-") as ["pump", "tiny", string];
    const a = generate({ family, tier, seed: Number(seed) });
    const b = generate({ family, tier, seed: Number(seed) });
    assert.equal(a.source, b.source, label);
    assert.equal(a.manifest.sha256, sha, `${label} digest changed`);
  }
});

test("tiny sets: witnesses are available and dead values are dead, per the reference", () => {
  for (let seed = 1; seed <= 24; seed++) {
    const family = (["pump", "truck", "building"] as const)[seed % 3]!;
    const g = generate({ family, tier: "tiny", seed });
    const m = g.model;
    const avail = referenceAvailability(m, []);
    for (const w of g.manifest.witnesses) {
      w.forEach((val, o) => assert.ok(avail[o]![m.options[o]!.values.indexOf(val)], `${family}-${seed}: witness value ${m.options[o]!.name}=${val}`));
    }
    assert.ok(g.manifest.dead.length >= 1);
    for (const d of g.manifest.dead) {
      const o = m.optionIndex.get(d.option)!;
      const v = m.options[o]!.values.indexOf(d.value);
      assert.equal(avail[o]![v], false, `${family}-${seed}: ${d.option}=${d.value} should be dead`);
      const verdict = checkExplanation(m, [], { option: o, value: v }, { rules: d.chain, choices: [] });
      assert.ok(verdict.correct && verdict.minimal, `${family}-${seed}: chain ${d.chain.join(",")}: ${verdict.reason}`);
    }
  }
});

test("dev sets: planted chains are minimal explanations", () => {
  const g = generate({ family: "truck", tier: "dev", seed: 3 });
  assert.equal(g.manifest.options, 500);
  assert.ok(g.manifest.dead.length >= 10);
  for (const d of g.manifest.dead) {
    const o = g.model.optionIndex.get(d.option)!;
    const target = { option: o, value: g.model.options[o]!.values.indexOf(d.value) };
    const v = checkExplanation(g.model, [], target, { rules: d.chain, choices: [] });
    assert.ok(v.correct && v.minimal, `${d.option}=${d.value}: ${v.reason}`);
    assert.ok(d.chain.length >= 2 && d.chain.length <= 6);
  }
});

test("different seeds give different sets", () => {
  const a = generate({ family: "pump", tier: "tiny", seed: 1 });
  const b = generate({ family: "pump", tier: "tiny", seed: 2 });
  assert.notEqual(a.manifest.sha256, b.manifest.sha256);
});
