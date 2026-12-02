// The interface every configurator engine implements, and the factory the
// server, runners and bench use to get one.

import { Choice, Model } from "../model/model.js";
import { notImplemented } from "../util/notimpl.js";
import { NaiveEngine } from "./naive.js";

/** Why a value is unavailable: rule names and the options of cited choices (SPEC 3). */
export interface Explanation {
  rules: string[];
  choices: string[];
}

export interface Engine {
  readonly name: string;
  /** avail[o][v] per SPEC 2.1. Throws if the choices are inconsistent. */
  availability(choices: readonly Choice[]): boolean[][];
  /** A minimal explanation for an unavailable value, or null if it is available. */
  explain(choices: readonly Choice[], target: Choice): Explanation | null;
}

export type EngineKind = "naive" | "propagator";

export function createEngine(model: Model, kind: EngineKind = "propagator"): Engine {
  return kind === "naive" ? new NaiveEngine(model) : new Propagator(model);
}

/**
 * The real engine: compiled constraint network, exact propagation with
 * search, incremental sessions and explanation extraction. See milestones
 * M03 and M04 in docs/TASKS.md.
 */
export class Propagator implements Engine {
  readonly name = "propagator";

  constructor(private readonly model: Model) {}

  availability(_choices: readonly Choice[]): boolean[][] {
    void this.model;
    return notImplemented("CF-301", "exact propagation");
  }

  explain(_choices: readonly Choice[], _target: Choice): Explanation | null {
    return notImplemented("CF-401", "minimal explanations");
  }
}
