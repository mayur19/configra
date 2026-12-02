import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { formatBom, referenceBom } from "../../src/reference/bom.js";
import { compileSource } from "../../src/model/compile.js";
import { consistent, referenceAvailability, satisfiable, TooLargeForReference } from "../../src/reference/brute.js";
import { BomError } from "../../src/reference/bom.js";
import { loadBomFixtures } from "../../src/runners/fixtures.js";

test("availability is global, not local", () => {
  // a = p forces b = s, which forces c = v, which forbids a = p.
  const m = compileSource('product "t"\noption a: enum { p, q };\noption b: enum { s, t };\noption c: enum { v, w };\n' +
    "rule r1: a == p -> b == s;\nrule r2: b == s -> c == v;\nrule r3: c == v -> a != p;");
  const avail = referenceAvailability(m, []);
  assert.deepEqual(avail[0], [false, true]);
  assert.deepEqual(avail[1], [true, true]);
  assert.deepEqual(avail[2], [true, true]);
});

test("a chosen option shows the alternatives the user could switch to", () => {
  const m = compileSource('product "t"\noption a: enum { x, y, z };\noption b: bool;\nrule r1: a == z -> b;\nrule r2: a == y -> not b;');
  const avail = referenceAvailability(m, [{ option: 0, value: 0 }, { option: 1, value: 1 }]);
  assert.deepEqual(avail[0], [true, false, true]);
  assert.deepEqual(avail[1], [true, true]);
  assert.equal(consistent(m, [{ option: 0, value: 1 }, { option: 1, value: 1 }]), false);
});

test("scoped search ignores rules that are not cited", () => {
  const m = compileSource('product "t"\noption a: bool;\nrule r1: a;\nrule r2: not a;');
  assert.equal(satisfiable(m, [-1]), false);
  assert.equal(satisfiable(m, [-1], { rules: [m.rules[0]!] }), true);
});

test("the reference refuses search spaces past its cap", () => {
  const opts = Array.from({ length: 20 }, (_, i) => `option o${i}: int 0..9;`).join("\n");
  const m = compileSource(`product "t"\n${opts}\nrule r: o19 + o18 > 100;`);
  assert.throws(() => satisfiable(m, new Int32Array(20).fill(-1)), TooLargeForReference);
});

test("the example models are consistent and have no dead values", () => {
  for (const f of ["hydrel-c40", "kestrun-hx", "modulor-cabin"]) {
    const m = compileSource(readFileSync(`models/${f}.cfr`, "utf8"));
    assert.ok(consistent(m, []), f);
    for (const row of referenceAvailability(m, [])) assert.ok(row.some(Boolean), f);
  }
});

test("reference BOM reproduces every hand-worked fixture", () => {
  const fxs = loadBomFixtures();
  assert.ok(fxs.length >= 8);
  for (const fx of fxs) {
    if (fx.expected !== undefined) {
      assert.equal(formatBom(referenceBom(fx.model, fx.assign)), fx.expected, fx.name);
    } else {
      assert.throws(() => referenceBom(fx.model, fx.assign), (err: unknown) => err instanceof BomError && err.code === fx.error, fx.name);
    }
  }
});
