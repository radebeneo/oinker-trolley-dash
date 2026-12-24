/**
 * Placeholder-art helpers for low-poly procedural meshes.
 *
 * ColoredGeometryBuilder bakes many boxes / cylinders / toruses, each with its own brand colour,
 * into ONE vertex-coloured BufferGeometry. A whole aisle segment or the trolley body then renders
 * in a single draw call with a single shared material. Only used at build time, never in update().
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Axis = 'x' | 'y' | 'z';

export class ColoredGeometryBuilder {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly color = new THREE.Color();

  /** Axis-aligned box centred at (x, y, z), optionally pre-rotated around X. */
  box(
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    color: THREE.ColorRepresentation,
    rotationX = 0,
  ): this {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    if (rotationX !== 0) geometry.rotateX(rotationX);
    geometry.translate(x, y, z);
    return this.push(geometry, color);
  }

  /** Cylinder whose length runs along `axis`, centred at (x, y, z). */
  cylinder(
    radius: number,
    length: number,
    segments: number,
    x: number,
    y: number,
    z: number,
    color: THREE.ColorRepresentation,
    axis: Axis = 'y',
  ): this {
    const geometry = new THREE.CylinderGeometry(radius, radius, length, segments);
    if (axis === 'x') geometry.rotateZ(Math.PI / 2);
    else if (axis === 'z') geometry.rotateX(Math.PI / 2);
    geometry.translate(x, y, z);
    return this.push(geometry, color);
  }

  /** Torus ring facing `axis` (default: facing +Z), centred at (x, y, z). */
  torus(
    radius: number,
    tube: number,
    x: number,
    y: number,
    z: number,
    color: THREE.ColorRepresentation,
    axis: Axis = 'z',
  ): this {
    const geometry = new THREE.TorusGeometry(radius, tube, 6, 20);
    if (axis === 'y') geometry.rotateX(Math.PI / 2);
    else if (axis === 'x') geometry.rotateY(Math.PI / 2);
    geometry.translate(x, y, z);
    return this.push(geometry, color);
  }

  /** Merge every part into a single geometry and release the temporary parts. */
  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts, false);
    this.parts.forEach((part) => part.dispose());
    this.parts.length = 0;
    if (!merged) throw new Error('[lowPolyKit] Failed to merge geometry parts.');
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }

  private push(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation): this {
    geometry.deleteAttribute('uv'); // vertex-coloured parts need no texture coordinates
    this.color.set(color); // sRGB hex -> linear working space
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = this.color.r;
      colors[i * 3 + 1] = this.color.g;
      colors[i * 3 + 2] = this.color.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(geometry);
    return this;
  }
}

/** Small deterministic PRNG (mulberry32) so procedural shelf stock is identical every load. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
