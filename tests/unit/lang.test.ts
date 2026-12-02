import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CompileError } from "../../src/lang/errors.js";
import { lex } from "../../src/lang/lexer.js";
import { parse, parseExpr } from "../../src/lang/parser.js";

function syntaxAt(src: string, line: number, col: number): void {
  assert.throws(() => parse(src), (err: unknown) => {
    assert.ok(err instanceof CompileError, String(err));
    assert.equal(err.code, "E_SYNTAX");
    assert.deepEqual(err.pos, { line, col });
    return true;
  });
}

test("lexer: kinds, positions and comments", () => {
  const toks = lex('option a: int 1..1_000; # c\n// d\nrule r: a <-> b -> "x\\"y";');
  const kinds = toks.map((t) => `${t.kind}:${t.text}`);
  assert.deepEqual(kinds.slice(0, 9), ["keyword:option", "ident:a", "punct::", "keyword:int", "int:1", "punct:..", "int:1_000", "punct:;", "keyword:rule"]);
  assert.equal(toks[6]!.value, 1000);
  const str = toks.find((t) => t.kind === "string")!;
  assert.equal(str.value, 'x"y');
  assert.deepEqual(toks[8]!.pos, { line: 3, col: 1 });
  assert.equal(toks.find((t) => t.text === "<->")!.kind, "punct");
});

test("lexer: errors carry positions", () => {
  assert.throws(() => lex('x\n  "open'), /2:3: E_SYNTAX: unterminated string/);
  assert.throws(() => lex("12ab"), /1:1: E_SYNTAX: bad number/);
  assert.throws(() => lex("a @ b"), /1:3: E_SYNTAX: unexpected character/);
  assert.throws(() => lex("99999999999"), /out of range/);
});

test("parser: precedence and associativity", () => {
  const e = parseExpr("a or b and not c -> d -> e");
  assert.equal(e.kind, "bin");
  if (e.kind !== "bin") return;
  assert.equal(e.op, "->");
  assert.equal(e.left.kind === "bin" && e.left.op, "or");
  assert.equal(e.right.kind === "bin" && e.right.op, "->");
  const m = parseExpr("1 + 2 * 3 - 4 / 2");
  assert.equal(m.kind === "bin" && m.op, "-");
  const n = parseExpr("x not in { a, b }");
  assert.ok(n.kind === "in" && n.negated);
  const r = parseExpr("x in -3..4");
  assert.ok(r.kind === "in" && r.set.kind === "range" && r.set.lo === -3);
  const neg = parseExpr("-5");
  assert.ok(neg.kind === "int" && neg.value === -5);
});

test("parser: the example models parse", () => {
  for (const f of ["hydrel-c40", "kestrun-hx", "modulor-cabin"]) {
    const file = parse(readFileSync(`models/${f}.cfr`, "utf8"));
    assert.ok(file.decls.some((d) => d.kind === "bom"));
    assert.ok(file.decls.some((d) => d.kind === "shape"));
  }
});

test("parser: rule text is kept for explanations", () => {
  const f = parse('product "p"\noption a: bool;\nrule r1: a  ->\n  not a message "m";');
  const r = f.decls.find((d) => d.kind === "rule");
  assert.ok(r && r.kind === "rule");
  assert.equal(r.text, "a -> not a");
  assert.equal(r.message, "m");
});

test("parser: syntax errors point at the first bad token", () => {
  syntaxAt('product "p"\noption a bool;', 2, 10);
  syntaxAt('product "p"\nrule r: a == ;', 2, 14);
  syntaxAt('product "p"\noption rule: bool;', 2, 8);
  syntaxAt('product "p"\nshape s { box size (1, 2) at (0, 0, 0); }', 2, 25);
  syntaxAt('product "p"\nshape s { cylinder radius 1 length 2 at (0,0,0) axis w; }', 2, 54);
  syntaxAt('product "p"\nbom { part "x" qty 1 pack 0; }', 2, 27);
  syntaxAt('product "p"\nshape s { box size (1,1,1) at (0,0,0) color "red"; }', 2, 45);
  syntaxAt('option a: bool;', 1, 1);
});
