// Page used by tests/perf/preview.mjs. It loads the seeded perf scene,
// draws frames and publishes timings on window.__bench.

import { api, describeError } from "./api.js";
import { Prim, Preview, PreviewNotBuilt } from "./preview.js";

interface BenchResult {
  ready: boolean;
  error?: string;
  task?: string;
  frameMs?: number[];
  updateMs?: number[];
}

const out: BenchResult = { ready: false };
(window as unknown as { __bench: BenchResult }).__bench = out;

async function run(): Promise<void> {
  const prims = Number(new URLSearchParams(location.search).get("prims") ?? 2000);
  try {
    const scene = await api.perfScene(prims);
    const canvas = document.getElementById("preview") as HTMLCanvasElement;
    const preview = new Preview(canvas);
    preview.setScene(scene.prims as Prim[]);
    const frameMs: number[] = [];
    for (let i = 0; i < 300; i++) {
      const t = performance.now();
      preview.frame();
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      frameMs.push(performance.now() - t);
    }
    const updateMs: number[] = [];
    for (let i = 0; i < 100; i++) {
      const index = (i * 37) % prims;
      const p = { ...(scene.prims[index] as Prim) };
      const t = performance.now();
      preview.update([{ index, prim: p }]);
      preview.frame();
      updateMs.push(performance.now() - t);
    }
    out.frameMs = frameMs;
    out.updateMs = updateMs;
  } catch (err) {
    out.error = describeError(err);
    if (err instanceof PreviewNotBuilt) out.task = err.task;
  }
  out.ready = true;
}

void run();
