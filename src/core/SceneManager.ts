/**
 * Three.js scene, camera, renderer, fog and warm store lighting.
 *
 * - WebGLRenderer: antialias, high-performance GPU, pixel ratio capped at 2.
 * - ResizeObserver on the stage container keeps the canvas crisp in portrait mobile and desktop
 *   frames. Narrow portrait aspects widen the vertical FOV so all 3 lanes stay on screen.
 * - Fog runs from world Z = -55 to -90 in the store's back-haze colour (= background colour), so
 *   aisle chunks recycled to the horizon fade in without popping.
 * - Camera sits at (camX, 4.2, 6.8) looking at (camX * 0.4, 1.2, -10), camX easing to playerX * 0.35.
 */

import * as THREE from 'three';
import { CAMERA, WORLD } from '../config/constants';

const DEG = Math.PI / 180;

export class SceneManager {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;

  private readonly lookTarget = new THREE.Vector3();
  private readonly resizeObserver: ResizeObserver;
  private camX = 0;
  private baseFov: number = CAMERA.fov;
  private fovKick = 0;
  private viewWidth = 0;
  private viewHeight = 0;
  private viewPixelRatio = 0;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    const canvas = this.renderer.domElement;
    canvas.classList.add('dash-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.container.appendChild(canvas);

    const haze = new THREE.Color(WORLD.fogColor);
    this.scene.background = haze;
    this.scene.fog = new THREE.Fog(haze, CAMERA.distance - WORLD.fogStartZ, CAMERA.distance - WORLD.fogEndZ);

    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
    this.addLights();

    this.resizeObserver = new ResizeObserver(this.onResize);
    this.resizeObserver.observe(this.container);
    this.resize(this.container.clientWidth, this.container.clientHeight);
    this.applyCameraPose();
  }

  get maxAnisotropy(): number {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  add(...objects: THREE.Object3D[]): void {
    this.scene.add(...objects);
  }

  /**
   * Ease the camera towards the player's lane and widen the FOV slightly with speed.
   * @param speedFeel 0 at start speed, 1 at Frenzy speed.
   */
  updateCamera(dt: number, playerX: number, speedFeel: number): void {
    const follow = 1 - Math.exp(-CAMERA.followSharpness * dt);
    this.camX += (playerX * CAMERA.followX - this.camX) * follow;

    const kickTarget = speedFeel * CAMERA.speedFovKick;
    this.fovKick += (kickTarget - this.fovKick) * (1 - Math.exp(-3 * dt));
    const fov = this.baseFov + this.fovKick;
    if (Math.abs(fov - this.camera.fov) > 0.005) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this.applyCameraPose();
  }

  /** Compile every shader up-front so the first played frame doesn't hitch. */
  warmUp(): void {
    this.renderer.compile(this.scene, this.camera);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /** Vertical FOV that keeps at least CAMERA.minHorizontalFov visible on narrow screens. */
  static fovForAspect(aspect: number): number {
    const halfH = (CAMERA.minHorizontalFov * DEG) / 2;
    const vertical = (2 * Math.atan(Math.tan(halfH) / Math.max(aspect, 0.1))) / DEG;
    return Math.min(CAMERA.maxFov, Math.max(CAMERA.fov, vertical));
  }

  private addLights(): void {
    const ambient = new THREE.AmbientLight(0xfff3df, 1.7);

    const key = new THREE.DirectionalLight(0xfff0d4, 2.6);
    key.position.set(-3.5, 11, 7);
    key.target.position.set(0, 0, -12);

    const fill = new THREE.DirectionalLight(0xdfeeff, 0.7);
    fill.position.set(5, 4, 10);
    fill.target.position.set(0, 1, 0);

    this.scene.add(ambient, key, key.target, fill, fill.target);
  }

  private applyCameraPose(): void {
    this.camera.position.set(this.camX, CAMERA.height, CAMERA.distance);
    this.lookTarget.set(this.camX * CAMERA.lookFollowX, CAMERA.lookY, CAMERA.lookZ);
    this.camera.lookAt(this.lookTarget);
  }

  private resize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const pixelRatio = Math.min(window.devicePixelRatio || 1, CAMERA.maxPixelRatio);
    if (w === this.viewWidth && h === this.viewHeight && pixelRatio === this.viewPixelRatio) return;

    this.viewWidth = w;
    this.viewHeight = h;
    this.viewPixelRatio = pixelRatio;

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false); // CSS sizes the canvas to 100% of the stage

    const aspect = w / h;
    this.baseFov = SceneManager.fovForAspect(aspect);
    this.camera.aspect = aspect;
    this.camera.fov = this.baseFov + this.fovKick;
    this.camera.updateProjectionMatrix();
  }

  private readonly onResize = (entries: ResizeObserverEntry[]): void => {
    const entry = entries[0];
    if (!entry) return;
    this.resize(entry.contentRect.width, entry.contentRect.height);
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault(); // allow the browser to restore the context
  };
}
