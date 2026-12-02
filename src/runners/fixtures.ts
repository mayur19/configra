// Loads the hand-worked fixtures in tests/fixtures.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compileSource } from "../model/compile.js";
import { Choice, Model } from "../model/model.js";
import { Explanation } from "../solver/engine.js";

export interface ExplainFixture {
  file: string;
  name: string;
  model: Model;
  choices: Choice[];
  target: Choice;
  minimal: Explanation[];
  notMinimal: Explanation[];
  wrong: Explanation[];
}

export interface BomFixture {
  file: string;
  name: string;
  model: Model;
  assign: Int32Array;
  expected?: string;
  error?: string;
}

export const FIXTURE_DIR = "tests/fixtures";

function load(dir: string): { file: string; data: Record<string, unknown> }[] {
  const full = join(FIXTURE_DIR, dir);
  return readdirSync(full).filter((f) => f.endsWith(".json")).sort().map((f) => ({
    file: join(full, f),
    data: JSON.parse(readFileSync(join(full, f), "utf8")) as Record<string, unknown>,
  }));
}

export function valueIndex(model: Model, option: string, value: string): Choice {
  const o = model.optionIndex.get(option);
  if (o === undefined) throw new Error(`fixture names unknown option ${option}`);
  const v = model.options[o]!.values.indexOf(value);
  if (v < 0) throw new Error(`fixture value ${value} is not in ${option}`);
  return { option: o, value: v };
}

export function loadExplainFixtures(): ExplainFixture[] {
  return load("explain").map(({ file, data }) => {
    const model = compileSource((data.source as string[]).join("\n"));
    const choices = Object.entries(data.choices as Record<string, string>).map(([o, v]) => valueIndex(model, o, v));
    const t = data.target as { option: string; value: string };
    return {
      file, name: data.name as string, model, choices, target: valueIndex(model, t.option, t.value),
      minimal: data.minimal as Explanation[], notMinimal: data.notMinimal as Explanation[], wrong: data.wrong as Explanation[],
    };
  });
}

export function loadBomFixtures(): BomFixture[] {
  return load("bom").map(({ file, data }) => {
    const model = compileSource((data.source as string[]).join("\n"));
    const assign = new Int32Array(model.options.length).fill(-1);
    for (const [o, v] of Object.entries(data.config as Record<string, string>)) {
      const c = valueIndex(model, o, v);
      assign[c.option] = c.value;
    }
    const fx: BomFixture = { file, name: data.name as string, model, assign };
    if (data.expected) fx.expected = (data.expected as string[]).map((l) => l + "\n").join("");
    if (data.error) fx.error = data.error as string;
    return fx;
  });
}
