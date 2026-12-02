// Turns rule-file text into tokens. Positions are 1-based line and column,
// counted in UTF-16 code units, which is what editors in the browser use.

import { CompileError, Pos } from "./errors.js";

export type TokenKind =
  | "ident" | "int" | "string" | "keyword" | "punct" | "eof";

export interface Token {
  kind: TokenKind;
  text: string;
  /** Numeric value for int tokens, decoded text for strings. */
  value?: number | string;
  pos: Pos;
  /** Offsets into the source, end exclusive. */
  start: number;
  end: number;
}

export const KEYWORDS = new Set([
  "product", "version", "option", "bool", "enum", "int", "step", "label",
  "rule", "message", "default", "group", "bom", "part", "assembly", "qty",
  "when", "pack", "shape", "box", "cylinder", "size", "at", "radius",
  "length", "axis", "color", "and", "or", "not", "in", "true", "false",
  "count",
]);

// Longest first so "<->" wins over "<-" and "<=".
const PUNCT = [
  "<->", "->", "..", "==", "!=", "<=", ">=",
  "{", "}", "(", ")", ",", ";", ":", "<", ">", "+", "-", "*", "/", "=",
];

const MAX_INT = 2 ** 31 - 1;

export function lex(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = (n: number): void => {
    for (let k = 0; k < n; k++) {
      if (src.charCodeAt(i) === 10) {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < src.length) {
    const c = src[i] as string;
    if (c === " " || c === "\t" || c === "\r" || c === "\n") {
      advance(1);
      continue;
    }
    if (c === "#" || (c === "/" && src[i + 1] === "/")) {
      while (i < src.length && src[i] !== "\n") advance(1);
      continue;
    }
    const pos: Pos = { line, col };
    if (isIdentStart(c)) {
      let j = i + 1;
      while (j < src.length && isIdentPart(src[j] as string)) j++;
      const text = src.slice(i, j);
      tokens.push({ kind: KEYWORDS.has(text) ? "keyword" : "ident", text, pos, start: i, end: j });
      advance(j - i);
      continue;
    }
    if (isDigit(c)) {
      let j = i + 1;
      while (j < src.length && (isDigit(src[j] as string) || src[j] === "_")) j++;
      if (j < src.length && isIdentStart(src[j] as string)) {
        throw new CompileError("E_SYNTAX", pos, `bad number '${src.slice(i, j + 1)}'`);
      }
      const text = src.slice(i, j);
      const digits = text.replace(/_/g, "");
      const value = Number(digits);
      if (text.endsWith("_") || !Number.isSafeInteger(value) || value > MAX_INT) {
        throw new CompileError("E_SYNTAX", pos, `number '${text}' is out of range`);
      }
      tokens.push({ kind: "int", text, value, pos, start: i, end: j });
      advance(j - i);
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let out = "";
      for (;;) {
        if (j >= src.length || src[j] === "\n") {
          throw new CompileError("E_SYNTAX", pos, "unterminated string");
        }
        const d = src[j] as string;
        if (d === '"') break;
        if (d === "\\") {
          const e = src[j + 1];
          if (e === '"' || e === "\\") out += e;
          else if (e === "n") out += "\n";
          else if (e === "t") out += "\t";
          else throw new CompileError("E_SYNTAX", { line, col: col + (j - i) }, `unknown escape '\\${e ?? ""}'`);
          j += 2;
          continue;
        }
        out += d;
        j++;
      }
      tokens.push({ kind: "string", text: src.slice(i, j + 1), value: out, pos, start: i, end: j + 1 });
      advance(j + 1 - i);
      continue;
    }
    const p = PUNCT.find((q) => src.startsWith(q, i));
    if (p === undefined) {
      throw new CompileError("E_SYNTAX", pos, `unexpected character '${c}'`);
    }
    tokens.push({ kind: "punct", text: p, pos, start: i, end: i + p.length });
    advance(p.length);
  }
  tokens.push({ kind: "eof", text: "", pos: { line, col }, start: i, end: i });
  return tokens;
}

function isIdentStart(c: string): boolean {
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
}
function isIdentPart(c: string): boolean {
  return isIdentStart(c) || isDigit(c);
}
function isDigit(c: string): boolean {
  return c >= "0" && c <= "9";
}
