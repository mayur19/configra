// Shared output helpers for the bar runners. Runners always exit 0 when they
// manage to run: they report a score, they do not gate the unit tests.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { isNotImplemented } from "../util/notimpl.js";

export interface Tally {
  pass: number;
  total: number;
  /** Failures caused by unbuilt parts, keyed by task ID. */
  blocked: Map<string, number>;
}

export function tally(): Tally {
  return { pass: 0, total: 0, blocked: new Map() };
}

export function recordFailure(t: Tally, err: unknown): string {
  if (isNotImplemented(err)) {
    t.blocked.set(err.task, (t.blocked.get(err.task) ?? 0) + 1);
    return `blocked by ${err.task}`;
  }
  return err instanceof Error ? err.message : String(err);
}

export function line(label: string, t: Tally): string {
  const pct = t.total === 0 ? "-" : `${((100 * t.pass) / t.total).toFixed(1)}%`;
  const blocked = [...t.blocked.entries()].map(([k, v]) => `${k}:${v}`).join(" ");
  return `${label.padEnd(34)} ${String(t.pass).padStart(7)} / ${String(t.total).padEnd(7)} ${pct.padStart(6)}${blocked ? `   blocked ${blocked}` : ""}`;
}

export function writeReport(path: string, data: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : v), 1) + "\n");
}

export function say(text: string): void {
  process.stdout.write(text + "\n");
}
