// Thin client for the local server. Every response is { data } or { error }.

export interface ApiError {
  code: string;
  message: string;
  task?: string;
}

export interface ModelInfo {
  product: string;
  version: number;
  options: { name: string; label: string; kind: string; values: string[] }[];
  groups: { title: string; members: string[] }[];
  defaults: Record<string, string>;
  engine: string;
}

export type Choices = Record<string, string>;

export class RequestFailed extends Error {
  constructor(readonly error: ApiError) {
    super(error.message);
  }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const init: RequestInit = body === undefined
    ? {}
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(path, init);
  const json = (await res.json()) as { data?: T; error?: ApiError };
  if (json.error) throw new RequestFailed(json.error);
  return json.data as T;
}

export const api = {
  models: () => call<{ id: string; product: string }[]>("/api/models"),
  model: (id: string) => call<ModelInfo>(`/api/models/${encodeURIComponent(id)}`),
  availability: (id: string, choices: Choices) =>
    call<{ available: Record<string, string[]> }>(`/api/models/${encodeURIComponent(id)}/availability`, { choices }),
  explain: (id: string, choices: Choices, option: string, value: string) =>
    call<{ available: boolean; rules?: { name: string; text: string }[]; choices?: string[] }>(
      `/api/models/${encodeURIComponent(id)}/explain`, { choices, option, value }),
  bom: (id: string, choices: Choices) => call<{ text: string }>(`/api/models/${encodeURIComponent(id)}/bom`, { choices }),
  scene: (id: string, choices: Choices) => call<{ prims: unknown[] }>(`/api/models/${encodeURIComponent(id)}/scene`, { choices }),
  perfScene: (prims: number) => call<{ prims: unknown[] }>(`/api/perf-scene?prims=${prims}`),
};

export function describeError(err: unknown): string {
  if (err instanceof RequestFailed) {
    return err.error.task ? `Not built yet (${err.error.task}): ${err.error.message}` : err.error.message;
  }
  return err instanceof Error ? err.message : String(err);
}
