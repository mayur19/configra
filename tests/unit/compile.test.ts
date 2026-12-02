import assert from "node:assert/strict";
import { test } from "node:test";
import { CompileError, ErrorCode } from "../../src/lang/errors.js";
import { compileSource } from "../../src/model/compile.js";
import { evalExpr, ruleHolds } from "../../src/model/eval.js";

const HEAD = 'product "t" version 1\n';

function fails(body: string, code: ErrorCode, line: number, col: number): void {
  assert.throws(() => compileSource(HEAD + body), (err: unknown) => {
    assert.ok(err instanceof CompileError, String(err));
    assert.equal(err.code, code, err.message);
    assert.deepEqual(err.pos, { line, col }, err.message);
    return true;
  });
}

test("domains", () => {
  const m = compileSource(HEAD + "option a: int 0..10 step 4;\noption b: enum { x, y };\noption c: bool;\noption d: int -2..2;");
  assert.deepEqual(m.options[0]!.num, [0, 4, 8]);
  assert.deepEqual(m.options[1]!.values, ["x", "y"]);
  assert.deepEqual(m.options[2]!.values, ["false", "true"]);
  assert.deepEqual(m.options[3]!.num, [-2, -1, 0, 1, 2]);
});

test("compile errors have stable codes and positions", () => {
  fails("rule r: zz;", "E_UNKNOWN_NAME", 2, 9);
  fails("option a: bool;\noption a: bool;", "E_DUP_NAME", 3, 1);
  fails("option a: bool;\nrule a: a;", "E_DUP_NAME", 3, 1);
  fails("option e: enum { x, x };", "E_DUP_NAME", 2, 21);
  fails("option a: int 0..5;\nrule r: a;", "E_TYPE", 3, 9);
  fails("option a: bool;\nrule r: a + 1 > 0;", "E_TYPE", 3, 9);
  fails("option e: enum { x, y };\nrule r: e == z;", "E_DOMAIN", 3, 14);
  fails("option e: enum { x, y };\nrule r: e in { x, q };", "E_DOMAIN", 3, 19);
  fails("option a: int 5..1;", "E_EMPTY_DOMAIN", 2, 1);
  fails("option a: int 0..9 step 0;", "E_EMPTY_DOMAIN", 2, 1);
  fails("option a: int 0..9;\nrule r: a / 0 > 1;", "E_DIV_ZERO", 3, 11);
  fails("option a: int 0..9;\noption b: int 0..9;\nrule r: a * b > 1;", "E_NONLINEAR", 4, 11);
  fails("option e: enum { x, y };\noption f: enum { x, z };\nrule r: e == f;", "E_TYPE", 4, 11);
  fails("option a: int 0..9;\nrule r: a < true;", "E_TYPE", 3, 11);
  fails("option a: bool;\ndefault a = 3;", "E_TYPE", 3, 13);
  fails("option a: int 0..9 step 3;\ndefault a = 4;", "E_DOMAIN", 3, 13);
});

test("bool counts as 0/1 only in quantities and dimensions", () => {
  compileSource(HEAD + 'option h: bool;\nbom { part "p" qty 1 + 2 * h; }');
  fails('option h: bool;\nrule r: 1 + h > 1;', "E_TYPE", 3, 13);
});

test("enum values resolve against the other side of a comparison", () => {
  const m = compileSource(HEAD + "option e: enum { x, y, z };\noption f: enum { x, y, z };\nrule r1: y == e;\nrule r2: e == f;\nrule r3: e not in { z };");
  assert.deepEqual(m.rules[0]!.vars, [0]);
  assert.deepEqual(m.rules[1]!.vars, [0, 1]);
  assert.equal(ruleHolds(m.rules[0]!.expr, m, [1, 0]), true);
  assert.equal(ruleHolds(m.rules[1]!.expr, m, [1, 0]), false);
  assert.equal(ruleHolds(m.rules[2]!.expr, m, [2, 0]), false);
});

test("division truncates towards zero; dividing by zero makes a rule false", () => {
  const m = compileSource(HEAD + "option n: int -7..7;\noption d: int -2..2;\nrule r: n / d >= -100;");
  const nIdx = (v: number): number => v + 7;
  const dIdx = (v: number): number => v + 2;
  const r = m.rules[0]!;
  const div = r.expr.k === "cmp" ? r.expr.a : r.expr;
  assert.equal(evalExpr(div, m, [nIdx(-7), dIdx(2)]), -3);
  assert.equal(evalExpr(div, m, [nIdx(7), dIdx(-2)]), -3);
  assert.equal(ruleHolds(r.expr, m, [nIdx(5), dIdx(0)]), false);
  assert.equal(ruleHolds(r.expr, m, [nIdx(5), dIdx(1)]), true);
});

test("count and iff", () => {
  const m = compileSource(HEAD + "option a: bool;\noption b: bool;\noption c: bool;\nrule r1: count(a, b, c) == 2;\nrule r2: a <-> b;");
  assert.equal(ruleHolds(m.rules[0]!.expr, m, [1, 1, 0]), true);
  assert.equal(ruleHolds(m.rules[0]!.expr, m, [1, 1, 1]), false);
  assert.equal(ruleHolds(m.rules[1]!.expr, m, [0, 0, 1]), true);
  assert.equal(ruleHolds(m.rules[1]!.expr, m, [0, 1, 1]), false);
});
