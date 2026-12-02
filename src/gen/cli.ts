// configra gen --family pump --tier large --seed 1 --out corpus
// Writes <family>-<tier>-<seed>.cfr and .manifest.json.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { intArg, parseArgs } from "../util/args.js";
import { generate, Tier } from "./generate.js";
import { Family } from "./words.js";

const FAMILY_LIST: Family[] = ["pump", "truck", "building"];
const TIERS: Tier[] = ["tiny", "dev", "large", "stress"];

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const tier = (args.get("tier") ?? "dev") as Tier;
  if (!TIERS.includes(tier)) throw new Error(`--tier must be one of ${TIERS.join(", ")}`);
  const fams = args.get("family") === undefined || args.get("family") === "all"
    ? FAMILY_LIST : [args.get("family") as Family];
  for (const f of fams) if (!FAMILY_LIST.includes(f)) throw new Error(`unknown family '${f}'`);
  const seed = intArg(args, "seed", 1);
  const count = intArg(args, "count", 1);
  const out = args.get("out") ?? "corpus";
  mkdirSync(out, { recursive: true });
  for (const family of fams) {
    for (let s = seed; s < seed + count; s++) {
      const t0 = performance.now();
      const g = generate({ family, tier, seed: s });
      const base = join(out, `${family}-${tier}-${s}`);
      writeFileSync(`${base}.cfr`, g.source);
      writeFileSync(`${base}.manifest.json`, JSON.stringify(g.manifest, null, 1) + "\n");
      const ms = (performance.now() - t0).toFixed(0);
      process.stdout.write(`${base}.cfr  options=${g.manifest.options} rules=${g.manifest.rules} dead=${g.manifest.dead.length} sha256=${g.manifest.sha256.slice(0, 12)} (${ms} ms)\n`);
    }
  }
}

main();
