// Local HTTP server for the configurator UI. Binds to loopback only.
//
//   GET  /api/models                      list of models in ./models
//   GET  /api/models/:id                  options, groups, defaults
//   POST /api/models/:id/availability     { choices: { option: value } }
//   POST /api/models/:id/explain          { choices, option, value }
//   POST /api/models/:id/bom              { choices }   (complete configuration)
//   POST /api/models/:id/scene            { choices }
//   GET  /api/perf-scene?prims=2000       seeded primitive list for the preview bench

import { readdirSync, readFileSync, statSync } from "node:fs";
import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { compileBom } from "../bom/bom.js";
import { CompileError } from "../lang/errors.js";
import { compileSource } from "../model/compile.js";
import { Choice, Model } from "../model/model.js";
import { BomError, formatBom } from "../reference/bom.js";
import { createEngine, EngineKind } from "../solver/engine.js";
import { isNotImplemented, notImplemented } from "../util/notimpl.js";
import { Rng } from "../util/rng.js";

const PORT = Number(process.env.CONFIGRA_PORT ?? 8740);
const HOST = "127.0.0.1";
const MODEL_DIR = resolve(process.env.CONFIGRA_MODELS ?? "models");
const WEB_DIR = resolve("web");
const MAX_BODY = 1 << 20;
const ENGINE = (process.env.CONFIGRA_ENGINE ?? "naive") as EngineKind;

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

interface Loaded {
  id: string;
  model: Model;
}

const models = new Map<string, Loaded>();

function loadModels(): void {
  for (const f of readdirSync(MODEL_DIR).filter((x) => x.endsWith(".cfr")).sort()) {
    const id = f.slice(0, -4);
    try {
      models.set(id, { id, model: compileSource(readFileSync(join(MODEL_DIR, f), "utf8")) });
    } catch (err) {
      const msg = err instanceof CompileError ? err.message : String(err);
      process.stderr.write(`skipping ${f}: ${msg}\n`);
    }
  }
}

function getModel(id: string): Model {
  const m = models.get(id);
  if (!m) throw new HttpError(404, "E_NOT_FOUND", `no model '${id}'`);
  return m.model;
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const type = req.headers["content-type"] ?? "";
  if (!type.startsWith("application/json")) throw new HttpError(415, "E_MEDIA_TYPE", "send application/json");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, "E_TOO_LARGE", "request body too large");
    chunks.push(chunk as Buffer);
  }
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
    if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error("not an object");
    return v as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "E_BAD_JSON", "body must be a JSON object");
  }
}

function parseChoices(model: Model, raw: unknown): Choice[] {
  if (raw === undefined) return [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new HttpError(400, "E_BAD_REQUEST", "choices must be an object of option: value");
  }
  return Object.entries(raw as Record<string, unknown>).map(([name, value]) => toChoice(model, name, value));
}

function toChoice(model: Model, name: string, value: unknown): Choice {
  const o = model.optionIndex.get(name);
  if (o === undefined) throw new HttpError(400, "E_BAD_REQUEST", `no option '${name}'`);
  const v = model.options[o]!.values.indexOf(String(value));
  if (v < 0) throw new HttpError(400, "E_BAD_REQUEST", `'${String(value)}' is not a value of ${name}`);
  return { option: o, value: v };
}

function describe(model: Model): unknown {
  return {
    product: model.product,
    version: model.version,
    options: model.options.map((o) => ({ name: o.name, label: o.label ?? o.name, kind: o.kind, values: o.values })),
    groups: model.groups.map((g) => ({ title: g.title, members: g.members.map((i) => model.options[i]!.name) })),
    defaults: Object.fromEntries(model.defaults.map((d) => [model.options[d.option]!.name, model.options[d.option]!.values[d.value]])),
    engine: ENGINE,
  };
}

async function api(req: IncomingMessage, url: URL): Promise<unknown> {
  const parts = url.pathname.split("/").filter(Boolean); // api, models, id, action
  if (parts[1] === "perf-scene" && req.method === "GET") return perfScene(Number(url.searchParams.get("prims") ?? 2000));
  if (parts[1] !== "models") throw new HttpError(404, "E_NOT_FOUND", "unknown endpoint");
  if (parts.length === 2 && req.method === "GET") {
    return [...models.values()].map((m) => ({
      id: m.id, product: m.model.product, options: m.model.options.length, rules: m.model.rules.length,
    }));
  }
  const model = getModel(parts[2] ?? "");
  if (parts.length === 3 && req.method === "GET") return describe(model);
  if (req.method !== "POST") throw new HttpError(405, "E_METHOD", "use POST");
  const body = await readJson(req);
  const choices = parseChoices(model, body.choices);
  switch (parts[3]) {
    case "availability": {
      const avail = createEngine(model, ENGINE).availability(choices);
      return {
        engine: ENGINE,
        available: Object.fromEntries(model.options.map((o) => [o.name, o.values.filter((_, v) => avail[o.index]![v])])),
      };
    }
    case "explain": {
      const target = toChoice(model, String(body.option), body.value);
      const exp = createEngine(model, ENGINE).explain(choices, target);
      if (exp === null) return { available: true };
      return {
        available: false,
        rules: exp.rules.map((name) => {
          const r = model.rules[model.ruleIndex.get(name)!]!;
          return { name, text: r.message ?? r.text };
        }),
        choices: exp.choices,
      };
    }
    case "bom": {
      const assign = new Int32Array(model.options.length).fill(-1);
      for (const c of choices) assign[c.option] = c.value;
      return { text: formatBom(compileBom(model).evaluate(assign)) };
    }
    case "scene":
      return notImplemented("CF-604", "scene evaluation for the preview");
  }
  throw new HttpError(404, "E_NOT_FOUND", "unknown action");
}

/** Seeded scene for the preview frame budget (P11, P12). */
function perfScene(prims: number): unknown {
  if (!Number.isInteger(prims) || prims < 1 || prims > 100_000) {
    throw new HttpError(400, "E_BAD_REQUEST", "prims must be 1..100000");
  }
  const rng = new Rng(2000);
  const cols = Math.ceil(Math.sqrt(prims));
  const out = [];
  for (let i = 0; i < prims; i++) {
    const at = [(i % cols) * 120, Math.floor(i / cols) * 120, rng.between(0, 40)];
    const color = `#${rng.below(0xffffff).toString(16).padStart(6, "0")}`;
    if (rng.chance(0.7)) out.push({ kind: "box", size: [rng.between(20, 100), rng.between(20, 100), rng.between(10, 80)], at, color });
    else out.push({ kind: "cylinder", radius: rng.between(8, 40), length: rng.between(20, 120), at, axis: rng.pick(["x", "y", "z"]), color });
  }
  return { prims: out };
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".map": "application/json",
};

function serveStatic(res: ServerResponse, pathname: string): void {
  const rel = pathname === "/" ? "index.html" : normalize(pathname).replace(/^[/\\]+/, "");
  const file = resolve(WEB_DIR, rel);
  if (!file.startsWith(WEB_DIR + "/") || !TYPES[extname(file)]) {
    send(res, 404, { error: { code: "E_NOT_FOUND", message: "not found" } });
    return;
  }
  try {
    if (!statSync(file).isFile()) throw new Error("not a file");
    res.writeHead(200, { "content-type": TYPES[extname(file)]!, "cache-control": "no-store" });
    res.end(readFileSync(file));
  } catch {
    send(res, 404, { error: { code: "E_NOT_FOUND", message: "not found" } });
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${HOST}`);
  if (!url.pathname.startsWith("/api/")) {
    serveStatic(res, url.pathname);
    return;
  }
  api(req, url).then(
    (data) => send(res, 200, { data }),
    (err: unknown) => {
      if (err instanceof HttpError) send(res, err.status, { error: { code: err.code, message: err.message } });
      else if (isNotImplemented(err)) send(res, 501, { error: { code: "E_NOT_IMPLEMENTED", task: err.task, message: err.message } });
      else if (err instanceof BomError) send(res, 422, { error: { code: err.code, message: err.message } });
      else {
        process.stderr.write(`internal error: ${err instanceof Error ? err.stack : String(err)}\n`);
        send(res, 500, { error: { code: "E_INTERNAL", message: "internal error" } });
      }
    },
  );
});

loadModels();
server.listen(PORT, HOST, () => {
  process.stdout.write(`configra listening on http://${HOST}:${PORT} (${models.size} models, engine=${ENGINE})\n`);
});
