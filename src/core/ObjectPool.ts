/**
 * Generic zero-allocation object pool.
 *
 * Items are created up-front (prewarm) or lazily by the factory, then recycled forever.
 * acquire()/release() never allocate once the pool has reached its working size, so pooled
 * meshes/entities can be spawned and despawned inside update(dt) without GC churn.
 */

export interface PoolHooks<T> {
  /** Called every time an item leaves the pool (show it, reset state, add to scene...). */
  onAcquire?: (item: T) => void;
  /** Called every time an item returns to the pool (hide it, detach it...). */
  onRelease?: (item: T) => void;
}

export class ObjectPool<T> {
  private readonly free: T[] = [];
  private readonly active: T[] = [];

  constructor(
    private readonly factory: () => T,
    private readonly hooks: PoolHooks<T> = {},
    prewarm = 0,
  ) {
    for (let i = 0; i < prewarm; i += 1) this.free.push(this.factory());
  }

  /** Take an item from the pool (creating one only if the pool is exhausted). */
  acquire(): T {
    const item = this.free.length > 0 ? (this.free.pop() as T) : this.factory();
    this.active.push(item);
    this.hooks.onAcquire?.(item);
    return item;
  }

  /** Return an active item to the pool. O(n) swap-remove, no allocation. */
  release(item: T): boolean {
    const index = this.active.indexOf(item);
    if (index < 0) return false;
    const last = this.active.length - 1;
    this.active[index] = this.active[last] as T;
    this.active.pop();
    this.free.push(item);
    this.hooks.onRelease?.(item);
    return true;
  }

  /** Return every active item to the pool. */
  releaseAll(): void {
    while (this.active.length > 0) {
      const item = this.active.pop() as T;
      this.free.push(item);
      this.hooks.onRelease?.(item);
    }
  }

  /** Live view of active items (do not mutate; order changes on release). */
  get activeItems(): ReadonlyArray<T> {
    return this.active;
  }

  get activeCount(): number {
    return this.active.length;
  }

  get freeCount(): number {
    return this.free.length;
  }

  /** Visit every item the pool owns (active and free), e.g. for disposal. */
  forEachItem(visit: (item: T) => void): void {
    for (let i = 0; i < this.active.length; i += 1) visit(this.active[i] as T);
    for (let i = 0; i < this.free.length; i += 1) visit(this.free[i] as T);
  }
}
