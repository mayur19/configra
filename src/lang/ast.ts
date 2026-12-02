import { Pos } from "./errors.js";

export type Expr =
  | { kind: "int"; value: number; pos: Pos }
  | { kind: "bool"; value: boolean; pos: Pos }
  | { kind: "name"; name: string; pos: Pos }
  | { kind: "neg"; arg: Expr; pos: Pos }
  | { kind: "not"; arg: Expr; pos: Pos }
  | { kind: "bin"; op: BinOp; left: Expr; right: Expr; pos: Pos }
  | { kind: "in"; arg: Expr; set: SetLit; negated: boolean; pos: Pos }
  | { kind: "count"; args: Expr[]; pos: Pos };

export type BinOp =
  | "->" | "<->" | "or" | "and"
  | "==" | "!=" | "<" | "<=" | ">" | ">="
  | "+" | "-" | "*" | "/";

export type Literal =
  | { kind: "int"; value: number; pos: Pos }
  | { kind: "bool"; value: boolean; pos: Pos }
  | { kind: "name"; name: string; pos: Pos };

export type SetLit =
  | { kind: "list"; items: Literal[]; pos: Pos }
  | { kind: "range"; lo: number; hi: number; pos: Pos };

export type TypeDecl =
  | { kind: "bool" }
  | { kind: "enum"; values: { name: string; pos: Pos }[] }
  | { kind: "int"; lo: number; hi: number; step: number };

export interface OptionDecl {
  kind: "option";
  name: string;
  type: TypeDecl;
  label?: string;
  pos: Pos;
}

export interface RuleDecl {
  kind: "rule";
  name: string;
  body: Expr;
  message?: string;
  pos: Pos;
  /** Source text of the body, used when a rule has no message. */
  text: string;
}

export interface DefaultDecl {
  kind: "default";
  option: string;
  value: Literal;
  pos: Pos;
}

export interface GroupDecl {
  kind: "group";
  title: string;
  members: { name: string; pos: Pos }[];
  pos: Pos;
}

export interface BomItem {
  kind: "part" | "assembly";
  number: string;
  qty: Expr;
  when?: Expr;
  pack?: number;
  children: BomItem[];
  pos: Pos;
}

export interface BomDecl {
  kind: "bom";
  items: BomItem[];
  pos: Pos;
}

export type Vec3 = [Expr, Expr, Expr];

export type Prim =
  | { kind: "box"; size: Vec3; at: Vec3; color?: string; pos: Pos }
  | {
      kind: "cylinder";
      radius: Expr;
      length: Expr;
      at: Vec3;
      axis: "x" | "y" | "z";
      color?: string;
      pos: Pos;
    };

export interface ShapeDecl {
  kind: "shape";
  name: string;
  when?: Expr;
  prims: Prim[];
  pos: Pos;
}

export type Decl = OptionDecl | RuleDecl | DefaultDecl | GroupDecl | BomDecl | ShapeDecl;

export interface RuleFile {
  product: string;
  version: number;
  decls: Decl[];
}
