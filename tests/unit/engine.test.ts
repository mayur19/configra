import assert from "node:assert/strict";
import { test } from "node:test";
import { compileBom } from "../../src/bom/bom.js";
import { generate } from "../../src/gen/generate.js";
import { referenceAvailability } from "../../src/reference/brute.js";
import { createEngine } from "../../src/solver/engine.js";
import { NaiveEngine } from "../../src/solver/naive.js";
import { isNotImplemented, NotImplemented } from "../../src/util/notimpl.js";

test("the naive engine never hides a possible value", () => {
  for (let seed = 1; seed <= 15; seed++) {
    const g = generate({ family: "building", tier: "tiny", seed });
    const naive = new NaiveEngine(g.model);
    const want = referenceAvailability(g.model, []);
    const got = naive.availability([]);
    want.forEach((row, o) => row.forEach((w, v) => {
      if (w) assert.ok(got[o]![v], `seed ${seed}: ${g.model.options[o]!.name}`);
    }));
  }
});

test("the naive engine refuses large rule sets", () => {
  const g = generate({ family: "pump", tier: "dev", seed: 1 });
  assert.throws(() => new NaiveEngine(g.model), (e: unknown) => e instanceof NotImplemented && e.task === "CF-301");
});

test("unbuilt parts name their task", () => {
  const g = generate({ family: "pump", tier: "tiny", seed: 1 });
  const engine = createEngine(g.model);
  const expectTask = (fn: () => unknown, task: string): void => {
    assert.throws(fn, (e: unknown) => isNotImplemented(e) && e.task === task);
  };
  expectTask(() => engine.availability([]), "CF-301");
  expectTask(() => engine.explain([], { option: 0, value: 0 }), "CF-401");
  expectTask(() => compileBom(g.model), "CF-501");
});
