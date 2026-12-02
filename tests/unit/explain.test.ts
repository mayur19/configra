import assert from "node:assert/strict";
import { test } from "node:test";
import { checkExplanation } from "../../src/explain/check.js";
import { referenceAvailability } from "../../src/reference/brute.js";
import { loadExplainFixtures } from "../../src/runners/fixtures.js";
import { Explanation } from "../../src/solver/engine.js";

const key = (e: Explanation): string => `${[...e.rules].sort().join(",")}|${[...e.choices].sort().join(",")}`;

test("fixture targets are unavailable", () => {
  for (const fx of loadExplainFixtures()) {
    const avail = referenceAvailability(fx.model, fx.choices);
    assert.equal(avail[fx.target.option]![fx.target.value], false, fx.name);
  }
});

test("the checker agrees with every hand-worked verdict", () => {
  for (const fx of loadExplainFixtures()) {
    for (const e of fx.minimal) {
      const v = checkExplanation(fx.model, fx.choices, fx.target, e);
      assert.ok(v.correct && v.minimal, `${fx.name}: ${key(e)} should be minimal (${v.reason})`);
    }
    for (const e of fx.notMinimal) {
      const v = checkExplanation(fx.model, fx.choices, fx.target, e);
      assert.ok(v.correct && !v.minimal, `${fx.name}: ${key(e)} should be correct but not minimal (${v.reason})`);
    }
    for (const e of fx.wrong) {
      const v = checkExplanation(fx.model, fx.choices, fx.target, e);
      assert.ok(!v.correct, `${fx.name}: ${key(e)} should be rejected`);
    }
  }
});

test("hand-worked lists name every minimal explanation", () => {
  // Brute force over all subsets of rules and choices: the minimal ones must
  // be exactly the list written by hand in the fixture.
  for (const fx of loadExplainFixtures()) {
    const rules = fx.model.rules.map((r) => r.name);
    const chosen = fx.choices.filter((c) => c.option !== fx.target.option).map((c) => fx.model.options[c.option]!.name);
    const items = [...rules.map((r) => ({ r })), ...chosen.map((c) => ({ c }))];
    const found = new Set<string>();
    for (let mask = 0; mask < 1 << items.length; mask++) {
      const e: Explanation = { rules: [], choices: [] };
      items.forEach((it, i) => {
        if (mask & (1 << i)) {
          if ("r" in it) e.rules.push(it.r);
          else e.choices.push(it.c);
        }
      });
      const v = checkExplanation(fx.model, fx.choices, fx.target, e);
      if (v.correct && v.minimal) found.add(key(e));
    }
    assert.deepEqual([...found].sort(), fx.minimal.map(key).sort(), fx.name);
  }
});

test("the checker rejects malformed explanations", () => {
  const fx = loadExplainFixtures()[0]!;
  const bad = (e: Explanation): string => checkExplanation(fx.model, fx.choices, fx.target, e).reason;
  assert.match(bad({ rules: ["nope"], choices: [] }), /no rule named/);
  assert.match(bad({ rules: ["r1", "r1"], choices: [] }), /cited twice/);
  assert.match(bad({ rules: ["r1"], choices: ["a"] }), /cannot be cited/);
  assert.match(bad({ rules: ["r1"], choices: ["zz"] }), /no option/);
});
