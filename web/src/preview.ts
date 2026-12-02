// WebGL preview, written against the raw WebGL 2 API with no 3D library.
// What exists: context setup and clearing. Meshing boxes and cylinders,
// instanced drawing, the orbit camera and incremental updates are on the
// task list (milestone M06).

export interface Prim {
  kind: "box" | "cylinder";
  size?: [number, number, number];
  radius?: number;
  length?: number;
  axis?: "x" | "y" | "z";
  at: [number, number, number];
  color: string;
}

export class PreviewNotBuilt extends Error {
  constructor(readonly task: string, what: string) {
    super(`${what} is not implemented yet (${task})`);
  }
}

export class Preview {
  private readonly gl: WebGL2RenderingContext;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: true });
    if (!gl) throw new Error("WebGL 2 is not available in this browser");
    this.gl = gl;
    this.clear();
  }

  clear(): void {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.125, 0.149, 0.172, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  /** Replace the whole scene. */
  setScene(_prims: Prim[]): void {
    throw new PreviewNotBuilt("CF-602", "meshing and drawing primitives");
  }

  /** Change some primitives in place (indices into the last scene). */
  update(_changes: { index: number; prim: Prim }[]): void {
    throw new PreviewNotBuilt("CF-607", "incremental scene updates");
  }

  /** Draw one frame. */
  frame(): void {
    throw new PreviewNotBuilt("CF-602", "drawing a frame");
  }
}
