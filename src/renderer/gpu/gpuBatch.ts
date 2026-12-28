/**
 * Triangles of one surface, in drawing order, sent to the GPU in as few draws as possible. One draw holds up to
 * `SLOTS` textures and any mix of normal and additive paint: colours are premultiplied, and additive ones carry alpha 0.
 */
import { Buffer, BufferUsage, Container, Geometry, GlProgram, Mesh, Shader, Texture, type TextureSource } from 'pixi.js';
import type { PenColor } from './penColor';

/** Every WebGL device has at least 16 units; fewer branches are cheaper in the shader. */
const SLOTS = 8;
const WORDS_PER_VERTEX = 6;
const SLOT_NAMES = Array.from({ length: SLOTS }, (_, i) => `uSlot${i}`);

const VERTEX = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
in vec4 aColor;
in float aSlot;
out vec2 vUV;
out vec4 vColor;
flat out int vSlot;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main(void) {
  vec3 at = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0);
  gl_Position = vec4(at.xy, 0.0, 1.0);
  vUV = aUV;
  vColor = aColor;
  vSlot = int(aSlot + 0.5);
}
`;

// A slot over SLOTS means "only the shape": the texture gives its alpha and the vertex its colour.
const FRAGMENT = `#version 300 es
in vec2 vUV;
in vec4 vColor;
flat in int vSlot;
out vec4 finalColor;
${SLOT_NAMES.map((name) => `uniform sampler2D ${name};`).join('\n')}
void main(void) {
  bool shape = vSlot >= ${SLOTS};
  int slot = shape ? vSlot - ${SLOTS} : vSlot;
  vec4 texel;
  ${SLOT_NAMES.map((name, i) => `${i > 0 ? 'else ' : ''}${i < SLOTS - 1 ? `if (slot == ${i}) ` : ''}texel = texture(${name}, vUV);`).join('\n  ')}
  finalColor = (shape ? vec4(texel.a) : texel) * vColor;
}
`;

/** One draw. Its arrays grow and are reused frame after frame. */
class Chunk {
  public vertices = 0;
  public indices = 0;
  public readonly sources: TextureSource[] = [];
  public readonly mesh: Mesh<Geometry, Shader>;
  private floats = new Float32Array(4096 * WORDS_PER_VERTEX);
  private words = new Uint32Array(this.floats.buffer);
  private order = new Uint32Array(4096 * 3);
  private readonly vertexBuffer = new Buffer({ data: this.floats, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  private readonly indexBuffer = new Buffer({ data: this.order, usage: BufferUsage.INDEX | BufferUsage.COPY_DST });
  private readonly geometry: Geometry;
  private readonly shader: Shader;

  constructor() {
    const stride = WORDS_PER_VERTEX * 4;
    const buffer = this.vertexBuffer;
    this.geometry = new Geometry({
      attributes: {
        aPosition: { buffer, format: 'float32x2', stride, offset: 0 },
        aUV: { buffer, format: 'float32x2', stride, offset: 8 },
        aColor: { buffer, format: 'unorm8x4', stride, offset: 16 },
        aSlot: { buffer, format: 'float32', stride, offset: 20 },
      },
      indexBuffer: this.indexBuffer,
    });
    this.shader = new Shader({
      glProgram: GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'gpu-world', preferredFragmentPrecision: 'highp' }),
      resources: Object.fromEntries(SLOT_NAMES.map((name) => [name, Texture.WHITE.source])),
    });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
  }

  public reset(): void {
    this.vertices = 0;
    this.indices = 0;
    this.sources.length = 0;
  }

  public vertex(x: number, y: number, u: number, v: number, color: number, slot: number): number {
    if ((this.vertices + 1) * WORDS_PER_VERTEX > this.floats.length) {
      const wider = new Float32Array(this.floats.length * 2);
      wider.set(this.floats);
      this.floats = wider;
      this.words = new Uint32Array(wider.buffer);
    }
    const at = this.vertices * WORDS_PER_VERTEX;
    this.floats[at] = x;
    this.floats[at + 1] = y;
    this.floats[at + 2] = u;
    this.floats[at + 3] = v;
    this.words[at + 4] = color;
    this.floats[at + 5] = slot;
    return this.vertices++;
  }

  public triangle(a: number, b: number, c: number): void {
    if (this.indices + 3 > this.order.length) {
      const wider = new Uint32Array(this.order.length * 2);
      wider.set(this.order);
      this.order = wider;
    }
    this.order[this.indices++] = a;
    this.order[this.indices++] = b;
    this.order[this.indices++] = c;
  }

  /** The seven numbers of a vertex already written, for the clip. */
  public read(index: number): readonly [number, number, number, number, number, number] {
    const at = index * WORDS_PER_VERTEX;
    return [this.floats[at], this.floats[at + 1], this.floats[at + 2], this.floats[at + 3], this.words[at + 4], this.floats[at + 5]];
  }

  public takeTriangles(from: number): Uint32Array {
    const taken = this.order.slice(from, this.indices);
    this.indices = from;
    return taken;
  }

  public send(): void {
    this.mesh.visible = this.indices > 0;
    if (this.indices === 0) return;
    this.vertexBuffer.setDataWithSize(this.floats, this.vertices * WORDS_PER_VERTEX, true);
    this.indexBuffer.setDataWithSize(this.order, this.indices, true);
    this.geometry.indexCount = this.indices;
  }

  /** Slots without a texture go back to white, so nothing that is destroyed later stays bound. */
  public bind(): void {
    SLOT_NAMES.forEach((name, i) => { this.shader.resources[name] = this.sources[i] ?? Texture.WHITE.source; });
  }

  public dispose(): void {
    this.reset();
    this.bind();
    this.mesh.destroy();
    this.geometry.destroy(true);
    this.shader.destroy();
  }
}

/** Premultiplied RGBA bytes in one word. An additive colour covers nothing: its alpha is 0. */
export function packColor({ r, g, b, a }: PenColor, opacity: number, additive: boolean): number {
  const alpha = Math.max(0, Math.min(1, a * opacity));
  const word = (Math.round(b * alpha) << 16) | (Math.round(g * alpha) << 8) | Math.round(r * alpha);
  return ((additive ? 0 : Math.round(alpha * 255) << 24) | word) >>> 0;
}

export class GpuBatch {
  public readonly container = new Container();
  private readonly chunks: Chunk[] = [];
  private used = 0;

  public begin(): void {
    this.used = 0;
    this.next();
  }

  /** The draw that takes the next shape, and the slot of its texture there. */
  public open(source: TextureSource): { readonly chunk: Chunk; readonly slot: number } {
    let chunk = this.chunks[this.used - 1];
    let slot = chunk.sources.indexOf(source);
    if (slot < 0) {
      if (chunk.sources.length === SLOTS) chunk = this.next();
      slot = chunk.sources.push(source) - 1;
    }
    return { chunk, slot };
  }

  public end(): void {
    this.chunks.forEach((chunk, i) => {
      if (i >= this.used) chunk.reset();
      chunk.bind();
      chunk.send();
    });
  }

  public dispose(): void {
    for (const chunk of this.chunks) chunk.dispose();
    this.chunks.length = 0;
    this.used = 0;
    this.container.destroy();
  }

  private next(): Chunk {
    let chunk = this.chunks[this.used];
    if (!chunk) {
      chunk = new Chunk();
      this.chunks.push(chunk);
      this.container.addChild(chunk.mesh);
    }
    this.used += 1;
    chunk.reset();
    return chunk;
  }
}

export type BatchChunk = Chunk;
/** Added to a slot, the texture only gives its shape. */
export const SHAPE_ONLY = SLOTS;
