// The configurator page. It keeps the user's choices, asks the server what
// is still available after each click, and shows explanations, the BOM and
// the preview as those parts of the engine come online.

import { api, Choices, describeError, ModelInfo } from "./api.js";
import { Preview } from "./preview.js";

interface State {
  modelId: string;
  info: ModelInfo;
  choices: Choices;
  available: Record<string, string[]>;
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
let state: State | undefined;
let preview: Preview | undefined;

async function start(): Promise<void> {
  try {
    preview = new Preview($("preview"));
  } catch (err) {
    $("preview-status").textContent = describeError(err);
  }
  const models = await api.models();
  const picker = $<HTMLSelectElement>("model-picker");
  for (const m of models) {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = m.product;
    picker.append(opt);
  }
  picker.addEventListener("change", () => void open(picker.value));
  if (models[0]) await open(models[0].id);
}

async function open(id: string): Promise<void> {
  const info = await api.model(id);
  $("engine-note").textContent = info.engine === "naive"
    ? "Using the simple engine: it can still offer values that lead nowhere."
    : "";
  state = { modelId: id, info, choices: {}, available: {} };
  await refresh();
}

async function refresh(): Promise<void> {
  if (!state) return;
  try {
    state.available = (await api.availability(state.modelId, state.choices)).available;
  } catch (err) {
    $("options").textContent = describeError(err);
    return;
  }
  render();
  void updateBom();
  void updateScene();
}

function render(): void {
  if (!state) return;
  const s = state;
  const root = $("options");
  root.replaceChildren();
  const grouped = new Set(s.info.groups.flatMap((g) => g.members));
  const groups = [...s.info.groups];
  const loose = s.info.options.filter((o) => !grouped.has(o.name)).map((o) => o.name);
  if (loose.length) groups.push({ title: "Other", members: loose });
  for (const g of groups) {
    const fs = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = g.title;
    fs.append(legend);
    for (const name of g.members) {
      const o = s.info.options.find((x) => x.name === name)!;
      const row = document.createElement("div");
      row.className = "opt";
      const label = document.createElement("label");
      label.textContent = o.label;
      const values = document.createElement("div");
      values.className = "values";
      for (const v of o.values) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = v;
        const on = s.available[name]?.includes(v) ?? false;
        if (s.choices[name] === v) b.classList.add("chosen");
        else if (!on) b.classList.add("off");
        b.addEventListener("click", () => void pick(name, v, on));
        values.append(b);
      }
      row.append(label, values);
      fs.append(row);
    }
    root.append(fs);
  }
}

async function pick(option: string, value: string, available: boolean): Promise<void> {
  if (!state) return;
  if (!available) {
    await explain(option, value);
    return;
  }
  const next = { ...state.choices };
  if (next[option] === value) delete next[option];
  else next[option] = value;
  state = { ...state, choices: next };
  await refresh();
}

async function explain(option: string, value: string): Promise<void> {
  if (!state) return;
  const box = $("explain");
  try {
    const r = await api.explain(state.modelId, state.choices, option, value);
    if (r.available) {
      box.textContent = `${option} = ${value} is available.`;
      return;
    }
    const lines = (r.rules ?? []).map((x) => `- ${x.text}`);
    for (const c of r.choices ?? []) lines.push(`- you chose ${c} = ${state.choices[c]}`);
    box.textContent = `${option} = ${value} is unavailable because:\n${lines.join("\n")}`;
    box.classList.remove("muted");
  } catch (err) {
    box.textContent = describeError(err);
  }
}

async function updateBom(): Promise<void> {
  if (!state) return;
  const box = $("bom");
  if (Object.keys(state.choices).length < state.info.options.length) {
    box.textContent = "Complete the configuration to see the BOM.";
    return;
  }
  try {
    box.textContent = (await api.bom(state.modelId, state.choices)).text;
    box.classList.remove("muted");
  } catch (err) {
    box.textContent = describeError(err);
  }
}

async function updateScene(): Promise<void> {
  if (!state || !preview) return;
  try {
    const scene = await api.scene(state.modelId, state.choices);
    preview.setScene(scene.prims as never);
    preview.frame();
    $("preview-status").textContent = "";
  } catch (err) {
    $("preview-status").textContent = describeError(err);
  }
}

void start();
