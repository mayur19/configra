// Speed bar. Measures every budget in bench/budgets.json that can run in
// Node; preview budgets are measured by tests/perf/preview.mjs.
//
//   npm run bench                 full tiers (what counts)
//   npm run bench -- --tier dev   quick look; every result is NOT ELIGIBLE

import { readFileSync } from "node:fs";
import { compileBom } from "../bom/bom.js";
import { generate, Generated, Tier } from "../gen/generate.js";
import { compileSource } from "../model/compile.js";
import { Choice } from "../model/model.js";
import { say, writeReport } from "../runners/report.js";
import { createEngine } from "../solver/engine.js";
import { parseArgs } from "../util/args.js";
import { isNotImplemented } from "../util/notimpl.js";
import { Rng } from "../util/rng.js";

interface Budget {
  id: string;
  what: string;
  tier: string;
  metric: "p95_ms" | "ms" | "MiB";
  limit: number;
  runner?: string;
}

interface Result {
  id: string;
  status: "MET" | "MISSED" | "BLOCKED" | "NOT ELIGIBLE" | "ELSEWHERE";
  value?: number;
  limit: number;
  metric: string;
  tier: string;
  note?: string;
}

const SAMPLES = 200;
const TARGET_CORES = 4;

function p95(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]!;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const override = args.get("tier") as Tier | undefined;
  const budgets = (JSON.parse(readFileSync("bench/budgets.json", "utf8")) as { budgets: Budget[] }).budgets;
  const cache = new Map<string, Generated>();
  const data = (tier: Tier): Generated => {
    let g = cache.get(tier);
    if (!g) {
      g = generate({ family: "pump", tier, seed: 1 });
      cache.set(tier, g);
    }
    return g;
  };

  const results: Result[] = [];
  for (const b of budgets) {
    const base = { id: b.id, limit: b.limit, metric: b.metric, tier: override ?? b.tier };
    if (b.runner) {
      results.push({ ...base, tier: b.tier, status: "ELSEWHERE", note: b.runner });
      continue;
    }
    const tier = (override ?? b.tier) as Tier;
    try {
      const value = measure(b.id, data(tier));
      const met = value <= b.limit;
      const offTarget = tier !== b.tier || navigatorCores() !== TARGET_CORES;
      const status: Result["status"] = !met ? "MISSED" : offTarget ? "NOT ELIGIBLE" : "MET";
      const r: Result = { ...base, status, value: Math.round(value * 10) / 10 };
      if (status === "NOT ELIGIBLE") r.note = tier !== b.tier ? `measured on ${tier}` : `machine has ${navigatorCores()} cores`;
      results.push(r);
    } catch (err) {
      if (!isNotImplemented(err)) throw err;
      results.push({ ...base, status: "BLOCKED", note: err.task });
    }
  }

  say(`bench  cores=${navigatorCores()}  node=${process.version}`);
  for (const r of results) {
    const v = r.value === undefined ? "-" : String(r.value);
    say(`${r.id}  ${r.status.padEnd(12)} ${v.padStart(9)} / ${String(r.limit).padEnd(6)} ${r.metric.padEnd(7)} ${r.tier.padEnd(10)} ${r.note ?? ""}`);
  }
  const met = results.filter((r) => r.status === "MET").length;
  say(`MET ${met} / ${budgets.length}`);
  writeReport("out/bench.json", { cores: navigatorCores(), node: process.version, results });
}

function navigatorCores(): number {
  return (globalThis as { navigator?: { hardwareConcurrency?: number } }).navigator?.hardwareConcurrency ?? 0;
}

function sessionScript(g: Generated, length: number): Choice[] {
  // follow witness 0 in a seeded order: every prefix is consistent
  const model = g.model;
  const w = g.manifest.witnesses[0]!;
  const order = new Rng(97).shuffled(model.options.map((o) => o.index)).slice(0, length);
  return order.map((o) => ({ option: o, value: model.options[o]!.values.indexOf(w[o]!) }));
}

function measure(id: string, g: Generated): number {
  const model = g.model;
  switch (id) {
    case "P01":
    case "P02": {
      const engine = createEngine(model);
      const script = sessionScript(g, SAMPLES);
      const times: number[] = [];
      for (let i = 1; i <= script.length; i++) {
        const t = performance.now();
        engine.availability(script.slice(0, i));
        times.push(performance.now() - t);
      }
      return p95(times);
    }
    case "P03": {
      const engine = createEngine(model);
      const t = performance.now();
      engine.availability([]);
      return performance.now() - t;
    }
    case "P04": {
      const t = performance.now();
      createEngine(compileSource(g.source)).availability([]);
      return performance.now() - t;
    }
    case "P05": {
      const t = performance.now();
      compileSource(g.source);
      return performance.now() - t;
    }
    case "P06":
    case "P07": {
      const engine = createEngine(model);
      const times: number[] = [];
      const dead = g.manifest.dead;
      for (let i = 0; i < SAMPLES; i++) {
        const d = dead[i % dead.length]!;
        const o = model.optionIndex.get(d.option)!;
        const t = performance.now();
        engine.explain([], { option: o, value: model.options[o]!.values.indexOf(d.value) });
        times.push(performance.now() - t);
      }
      return p95(times);
    }
    case "P08": {
      const bom = compileBom(model);
      const ws = g.manifest.witnesses.map((w) => w.map((v, o) => model.options[o]!.values.indexOf(v)));
      const times: number[] = [];
      for (let i = 0; i < SAMPLES; i++) {
        const t = performance.now();
        bom.evaluate(ws[i % ws.length]!);
        times.push(performance.now() - t);
      }
      return p95(times);
    }
    case "P09": {
      const script = sessionScript(g, 300);
      const t = performance.now();
      const engine = createEngine(model);
      for (let i = 1; i <= script.length; i++) engine.availability(script.slice(0, i));
      return performance.now() - t;
    }
    case "P10": {
      const before = process.memoryUsage().heapUsed;
      const engine = createEngine(compileSource(g.source));
      engine.availability([]);
      return (process.memoryUsage().heapUsed - before) / (1 << 20);
    }
  }
  throw new Error(`no measurement for ${id}`);
}

main();
