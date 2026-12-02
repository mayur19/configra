// Preview frame budgets (P11, P12 in bench/budgets.json), measured in Chrome
// through Playwright with software rendering, the way the target machine
// runs it. Starts its own server on a spare port.
//
//   npm run build && npm run preview-perf

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdirSync, writeFileSync } from "node:fs";

const PORT = 8790 + Math.floor(Math.random() * 100);
const PRIMS = 2000;
const budgets = JSON.parse(readFileSync("bench/budgets.json", "utf8")).budgets;
const limit = (id) => budgets.find((b) => b.id === id).limit;

function p95(xs) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
}

function report(rows) {
  for (const r of rows) {
    const v = r.value === undefined ? "-" : r.value.toFixed(1);
    process.stdout.write(`${r.id}  ${r.status.padEnd(9)} ${v.padStart(8)} / ${String(r.limit).padEnd(5)} p95_ms  ${r.note ?? ""}\n`);
  }
  mkdirSync("out", { recursive: true });
  writeFileSync("out/preview-perf.json", JSON.stringify(rows, null, 1) + "\n");
}

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  report(["P11", "P12"].map((id) => ({ id, status: "BLOCKED", limit: limit(id), note: "playwright is not installed" })));
  process.exit(0);
}

const server = spawn(process.execPath, ["dist/src/server/main.js"], {
  env: { ...process.env, CONFIGRA_PORT: String(PORT) },
  stdio: ["ignore", "pipe", "inherit"],
});
await new Promise((resolve, reject) => {
  server.stdout.on("data", (d) => { if (String(d).includes("listening")) resolve(); });
  server.on("exit", (code) => reject(new Error(`server exited with ${code}`)));
});

let browser;
try {
  browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
} catch (err) {
  server.kill();
  report(["P11", "P12"].map((id) => ({ id, status: "BLOCKED", limit: limit(id), note: `cannot start Chrome: ${String(err.message).split("\n")[0]}` })));
  process.exit(0);
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://127.0.0.1:${PORT}/preview.html?prims=${PRIMS}`);
  await page.waitForFunction(() => window.__bench && window.__bench.ready, null, { timeout: 120_000 });
  const r = await page.evaluate(() => window.__bench);
  if (r.error) {
    const note = r.task ? `blocked by ${r.task}` : r.error;
    report(["P11", "P12"].map((id) => ({ id, status: r.task ? "BLOCKED" : "ERROR", limit: limit(id), note })));
  } else {
    const rows = [
      { id: "P11", value: p95(r.frameMs), limit: limit("P11") },
      { id: "P12", value: p95(r.updateMs), limit: limit("P12") },
    ].map((x) => ({ ...x, status: x.value <= x.limit ? "MET" : "MISSED" }));
    report(rows);
  }
} finally {
  await browser.close();
  server.kill();
}
