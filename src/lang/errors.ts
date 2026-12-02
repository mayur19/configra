export type ErrorCode =
  | "E_SYNTAX"
  | "E_UNKNOWN_NAME"
  | "E_DUP_NAME"
  | "E_TYPE"
  | "E_DOMAIN"
  | "E_EMPTY_DOMAIN"
  | "E_DIV_ZERO"
  | "E_NONLINEAR";

export interface Pos {
  line: number;
  col: number;
}

/** A compile error with a stable code and the position of the first bad token. */
export class CompileError extends Error {
  readonly code: ErrorCode;
  readonly pos: Pos;
  constructor(code: ErrorCode, pos: Pos, message: string) {
    super(`${pos.line}:${pos.col}: ${code}: ${message}`);
    this.name = "CompileError";
    this.code = code;
    this.pos = pos;
  }
}
