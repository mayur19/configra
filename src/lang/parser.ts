// Recursive-descent parser for .cfr files, following the grammar in
// docs/SPEC.md section 1.1. It only checks syntax; names and types are the
// compiler's job (src/model/compile.ts).

import {
  BomDecl, BomItem, Decl, DefaultDecl, Expr, GroupDecl, Literal, OptionDecl,
  Prim, RuleDecl, RuleFile, SetLit, ShapeDecl, TypeDecl, Vec3,
} from "./ast.js";
import { CompileError, Pos } from "./errors.js";
import { lex, Token } from "./lexer.js";

export function parse(src: string): RuleFile {
  return new Parser(src, lex(src)).file();
}

/** Parses a single expression, for the API and tests. */
export function parseExpr(src: string): Expr {
  const p = new Parser(src, lex(src));
  const e = p.expr();
  p.expectEof();
  return e;
}

class Parser {
  private i = 0;

  constructor(private readonly src: string, private readonly toks: Token[]) {}

  file(): RuleFile {
    this.keyword("product");
    const product = this.string();
    let version = 1;
    if (this.acceptKeyword("version")) version = this.int();
    const decls: Decl[] = [];
    while (this.peek().kind !== "eof") decls.push(this.decl());
    return { product, version, decls };
  }

  expectEof(): void {
    const t = this.peek();
    if (t.kind !== "eof") this.fail(t, `unexpected '${t.text}' after expression`);
  }

  // ---- declarations -------------------------------------------------------

  private decl(): Decl {
    const t = this.peek();
    if (t.kind === "keyword") {
      switch (t.text) {
        case "option": return this.option();
        case "rule": return this.rule();
        case "default": return this.default();
        case "group": return this.group();
        case "bom": return this.bom();
        case "shape": return this.shape();
      }
    }
    return this.fail(t, `expected a declaration, found '${t.text || "end of file"}'`);
  }

  private option(): OptionDecl {
    const pos = this.keyword("option");
    const name = this.ident();
    this.punct(":");
    const type = this.type();
    const decl: OptionDecl = { kind: "option", name, type, pos };
    if (this.acceptKeyword("label")) decl.label = this.string();
    this.punct(";");
    return decl;
  }

  private type(): TypeDecl {
    const t = this.next();
    if (t.kind === "keyword" && t.text === "bool") return { kind: "bool" };
    if (t.kind === "keyword" && t.text === "enum") {
      this.punct("{");
      const values = [this.identWithPos()];
      while (this.acceptPunct(",")) values.push(this.identWithPos());
      this.punct("}");
      return { kind: "enum", values };
    }
    if (t.kind === "keyword" && t.text === "int") {
      const lo = this.signedInt();
      this.punct("..");
      const hi = this.signedInt();
      let step = 1;
      if (this.acceptKeyword("step")) step = this.int();
      return { kind: "int", lo, hi, step };
    }
    return this.fail(t, `expected bool, enum or int, found '${t.text}'`);
  }

  private rule(): RuleDecl {
    const pos = this.keyword("rule");
    const name = this.ident();
    this.punct(":");
    const startTok = this.peek();
    const body = this.expr();
    const endTok = this.toks[this.i - 1] as Token;
    const text = this.src.slice(startTok.start, endTok.end).replace(/\s+/g, " ");
    const decl: RuleDecl = { kind: "rule", name, body, pos, text };
    if (this.acceptKeyword("message")) decl.message = this.string();
    this.punct(";");
    return decl;
  }

  private default(): DefaultDecl {
    const pos = this.keyword("default");
    const option = this.ident();
    this.punct("=");
    const value = this.literal();
    this.punct(";");
    return { kind: "default", option, value, pos };
  }

  private group(): GroupDecl {
    const pos = this.keyword("group");
    const title = this.string();
    this.punct("{");
    const members = [this.identWithPos()];
    while (this.acceptPunct(",")) members.push(this.identWithPos());
    this.punct("}");
    return { kind: "group", title, members, pos };
  }

  private bom(): BomDecl {
    const pos = this.keyword("bom");
    return { kind: "bom", items: this.bomBlock(), pos };
  }

  private bomBlock(): BomItem[] {
    this.punct("{");
    const items: BomItem[] = [];
    while (!this.acceptPunct("}")) items.push(this.bomItem());
    return items;
  }

  private bomItem(): BomItem {
    const t = this.next();
    if (t.kind !== "keyword" || (t.text !== "part" && t.text !== "assembly")) {
      return this.fail(t, `expected 'part' or 'assembly', found '${t.text}'`);
    }
    const number = this.string();
    this.keyword("qty");
    const qty = this.expr();
    const item: BomItem = { kind: t.text, number, qty, children: [], pos: t.pos };
    if (this.acceptKeyword("when")) item.when = this.expr();
    if (t.text === "part") {
      if (this.acceptKeyword("pack")) {
        const packTok = this.peek();
        item.pack = this.int();
        if (item.pack <= 0) this.fail(packTok, "pack size must be positive");
      }
      this.punct(";");
    } else {
      item.children = this.bomBlock();
    }
    return item;
  }

  private shape(): ShapeDecl {
    const pos = this.keyword("shape");
    const name = this.ident();
    const decl: ShapeDecl = { kind: "shape", name, prims: [], pos };
    if (this.acceptKeyword("when")) decl.when = this.expr();
    this.punct("{");
    while (!this.acceptPunct("}")) decl.prims.push(this.prim());
    return decl;
  }

  private prim(): Prim {
    const t = this.next();
    if (t.kind === "keyword" && t.text === "box") {
      this.keyword("size");
      const size = this.vec3();
      this.keyword("at");
      const at = this.vec3();
      const prim: Prim = { kind: "box", size, at, pos: t.pos };
      if (this.acceptKeyword("color")) prim.color = this.color();
      this.punct(";");
      return prim;
    }
    if (t.kind === "keyword" && t.text === "cylinder") {
      this.keyword("radius");
      const radius = this.expr();
      this.keyword("length");
      const length = this.expr();
      this.keyword("at");
      const at = this.vec3();
      let axis: "x" | "y" | "z" = "z";
      if (this.acceptKeyword("axis")) {
        const a = this.next();
        if (a.kind !== "ident" || (a.text !== "x" && a.text !== "y" && a.text !== "z")) {
          this.fail(a, `axis must be x, y or z, found '${a.text}'`);
        }
        axis = a.text as "x" | "y" | "z";
      }
      const prim: Prim = { kind: "cylinder", radius, length, at, axis, pos: t.pos };
      if (this.acceptKeyword("color")) prim.color = this.color();
      this.punct(";");
      return prim;
    }
    return this.fail(t, `expected 'box' or 'cylinder', found '${t.text}'`);
  }

  private vec3(): Vec3 {
    this.punct("(");
    const x = this.expr();
    this.punct(",");
    const y = this.expr();
    this.punct(",");
    const z = this.expr();
    this.punct(")");
    return [x, y, z];
  }

  private color(): string {
    const t = this.peek();
    const c = this.string();
    if (!/^#[0-9a-fA-F]{6}$/.test(c)) this.fail(t, `color must look like "#rrggbb", found "${c}"`);
    return c.toLowerCase();
  }

  // ---- expressions --------------------------------------------------------

  expr(): Expr {
    return this.implies();
  }

  private implies(): Expr {
    const left = this.or();
    const t = this.peek();
    if (t.kind === "punct" && (t.text === "->" || t.text === "<->")) {
      this.i++;
      const right = this.implies();
      return { kind: "bin", op: t.text, left, right, pos: t.pos };
    }
    return left;
  }

  private or(): Expr {
    let left = this.and();
    for (;;) {
      const t = this.peek();
      if (!(t.kind === "keyword" && t.text === "or")) return left;
      this.i++;
      left = { kind: "bin", op: "or", left, right: this.and(), pos: t.pos };
    }
  }

  private and(): Expr {
    let left = this.not();
    for (;;) {
      const t = this.peek();
      if (!(t.kind === "keyword" && t.text === "and")) return left;
      this.i++;
      left = { kind: "bin", op: "and", left, right: this.not(), pos: t.pos };
    }
  }

  private not(): Expr {
    const t = this.peek();
    if (t.kind === "keyword" && t.text === "not") {
      this.i++;
      return { kind: "not", arg: this.not(), pos: t.pos };
    }
    return this.compare();
  }

  private compare(): Expr {
    const left = this.sum();
    const t = this.peek();
    if (t.kind === "punct" && ["==", "!=", "<", "<=", ">", ">="].includes(t.text)) {
      this.i++;
      const op = t.text as "==" | "!=" | "<" | "<=" | ">" | ">=";
      return { kind: "bin", op, left, right: this.sum(), pos: t.pos };
    }
    if (t.kind === "keyword" && t.text === "in") {
      this.i++;
      return { kind: "in", arg: left, set: this.set(), negated: false, pos: t.pos };
    }
    const t2 = this.toks[this.i + 1];
    if (t.kind === "keyword" && t.text === "not" && t2?.kind === "keyword" && t2.text === "in") {
      this.i += 2;
      return { kind: "in", arg: left, set: this.set(), negated: true, pos: t.pos };
    }
    return left;
  }

  private sum(): Expr {
    let left = this.product();
    for (;;) {
      const t = this.peek();
      if (!(t.kind === "punct" && (t.text === "+" || t.text === "-"))) return left;
      this.i++;
      left = { kind: "bin", op: t.text, left, right: this.product(), pos: t.pos };
    }
  }

  private product(): Expr {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      if (!(t.kind === "punct" && (t.text === "*" || t.text === "/"))) return left;
      this.i++;
      left = { kind: "bin", op: t.text, left, right: this.unary(), pos: t.pos };
    }
  }

  private unary(): Expr {
    const t = this.peek();
    if (t.kind === "punct" && t.text === "-") {
      this.i++;
      const arg = this.unary();
      if (arg.kind === "int") return { kind: "int", value: -arg.value, pos: t.pos };
      return { kind: "neg", arg, pos: t.pos };
    }
    return this.primary();
  }

  private primary(): Expr {
    const t = this.next();
    if (t.kind === "int") return { kind: "int", value: t.value as number, pos: t.pos };
    if (t.kind === "ident") return { kind: "name", name: t.text, pos: t.pos };
    if (t.kind === "keyword" && (t.text === "true" || t.text === "false")) {
      return { kind: "bool", value: t.text === "true", pos: t.pos };
    }
    if (t.kind === "keyword" && t.text === "count") {
      this.punct("(");
      const args = [this.expr()];
      while (this.acceptPunct(",")) args.push(this.expr());
      this.punct(")");
      return { kind: "count", args, pos: t.pos };
    }
    if (t.kind === "punct" && t.text === "(") {
      const e = this.expr();
      this.punct(")");
      return e;
    }
    return this.fail(t, `expected an expression, found '${t.text || "end of file"}'`);
  }

  private set(): SetLit {
    const t = this.peek();
    if (t.kind === "punct" && t.text === "{") {
      this.i++;
      const items = [this.literal()];
      while (this.acceptPunct(",")) items.push(this.literal());
      this.punct("}");
      return { kind: "list", items, pos: t.pos };
    }
    if (t.kind === "int" || (t.kind === "punct" && t.text === "-")) {
      const lo = this.signedInt();
      this.punct("..");
      const hi = this.signedInt();
      return { kind: "range", lo, hi, pos: t.pos };
    }
    return this.fail(t, `expected '{' or a range after 'in', found '${t.text}'`);
  }

  private literal(): Literal {
    const t = this.peek();
    if (t.kind === "int" || (t.kind === "punct" && t.text === "-")) {
      return { kind: "int", value: this.signedInt(), pos: t.pos };
    }
    this.i++;
    if (t.kind === "ident") return { kind: "name", name: t.text, pos: t.pos };
    if (t.kind === "keyword" && (t.text === "true" || t.text === "false")) {
      return { kind: "bool", value: t.text === "true", pos: t.pos };
    }
    return this.fail(t, `expected a value, found '${t.text}'`);
  }

  // ---- token helpers ------------------------------------------------------

  private peek(): Token {
    return this.toks[this.i] as Token;
  }

  private next(): Token {
    const t = this.toks[this.i] as Token;
    if (t.kind !== "eof") this.i++;
    return t;
  }

  private keyword(k: string): Pos {
    const t = this.next();
    if (t.kind !== "keyword" || t.text !== k) this.fail(t, `expected '${k}', found '${t.text || "end of file"}'`);
    return t.pos;
  }

  private acceptKeyword(k: string): boolean {
    const t = this.peek();
    if (t.kind === "keyword" && t.text === k) {
      this.i++;
      return true;
    }
    return false;
  }

  private punct(p: string): Pos {
    const t = this.next();
    if (t.kind !== "punct" || t.text !== p) this.fail(t, `expected '${p}', found '${t.text || "end of file"}'`);
    return t.pos;
  }

  private acceptPunct(p: string): boolean {
    const t = this.peek();
    if (t.kind === "punct" && t.text === p) {
      this.i++;
      return true;
    }
    return false;
  }

  private ident(): string {
    return this.identWithPos().name;
  }

  private identWithPos(): { name: string; pos: Pos } {
    const t = this.next();
    if (t.kind !== "ident") {
      const why = t.kind === "keyword" ? `'${t.text}' is a reserved word` : `found '${t.text || "end of file"}'`;
      this.fail(t, `expected a name, ${why}`);
    }
    return { name: t.text, pos: t.pos };
  }

  private string(): string {
    const t = this.next();
    if (t.kind !== "string") this.fail(t, `expected a string, found '${t.text || "end of file"}'`);
    return t.value as string;
  }

  private int(): number {
    const t = this.next();
    if (t.kind !== "int") this.fail(t, `expected a number, found '${t.text || "end of file"}'`);
    return t.value as number;
  }

  private signedInt(): number {
    if (this.acceptPunct("-")) return -this.int();
    return this.int();
  }

  private fail(t: Token, msg: string): never {
    throw new CompileError("E_SYNTAX", t.pos, msg);
  }
}
