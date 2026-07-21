export type Easing = (progress: number) => number;

export const EasingFunctions = {
  linear: (t: number): number => t,
  easeOutCubic: (t: number): number => 1 - (1 - t) ** 3,
  easeInOutCubic: (t: number): number =>
    t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
  easeOutBack: (t: number): number => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
} as const satisfies Record<string, Easing>;

export interface UIAnimationClip {
  readonly durationMs: number;
  start?(): void;
  update(progress: number): void;
  complete?(): void;
  cancel?(): void;
}

interface AnimationGroup {
  readonly clips: readonly UIAnimationClip[];
  readonly durationMs: number;
  elapsedMs: number;
  started: boolean;
}

export interface TweenOptions {
  readonly easing?: Easing;
  readonly onStart?: () => void;
  readonly onComplete?: () => void;
  readonly onCancel?: () => void;
}

export function tween(
  durationMs: number,
  update: (progress: number) => void,
  options: TweenOptions = {},
): UIAnimationClip {
  const easing = options.easing ?? EasingFunctions.linear;
  const clip: UIAnimationClip = {
    durationMs: Math.max(0, durationMs),
    update: (progress) => update(easing(progress)),
  };
  if (options.onStart) clip.start = options.onStart;
  if (options.onComplete) clip.complete = options.onComplete;
  if (options.onCancel) clip.cancel = options.onCancel;
  return clip;
}

export function delay(durationMs: number): UIAnimationClip {
  return tween(durationMs, () => {});
}

export function call(callback: () => void): UIAnimationClip {
  return tween(0, () => {}, { onStart: callback });
}

/**
 * Scene-local presentation timeline. Each enqueued group runs sequentially;
 * clips inside a group run in parallel.
 */
export class UIAnimationQueue {
  private groups: AnimationGroup[] = [];
  private idleWaiters: Array<() => void> = [];
  private _speed = 1;
  private destroyed = false;

  get isBusy(): boolean {
    return this.groups.length > 0;
  }

  get speed(): number {
    return this._speed;
  }

  set speed(value: number) {
    this._speed = Math.max(0.1, value);
  }

  enqueue(clip: UIAnimationClip): void {
    this.enqueueParallel([clip]);
  }

  enqueueParallel(clips: readonly UIAnimationClip[]): void {
    if (this.destroyed || clips.length === 0) return;
    this.groups.push({
      clips,
      durationMs: Math.max(...clips.map((clip) => clip.durationMs), 0),
      elapsedMs: 0,
      started: false,
    });
  }

  update(deltaMs: number): void {
    if (this.destroyed || !this.isBusy) return;

    let budget = Math.max(0, deltaMs) * this._speed;
    let safety = 0;
    while (this.groups.length > 0 && safety++ < 1000) {
      const group = this.groups[0]!;
      if (!group.started) {
        group.started = true;
        for (const clip of group.clips) this.runSafely(() => clip.start?.());
      }

      if (group.durationMs <= 0) {
        this.finishCurrentGroup();
        continue;
      }

      const remaining = group.durationMs - group.elapsedMs;
      const consumed = Math.min(remaining, budget);
      group.elapsedMs += consumed;
      budget -= consumed;

      for (const clip of group.clips) {
        const progress = clip.durationMs <= 0
          ? 1
          : Math.min(1, group.elapsedMs / clip.durationMs);
        this.runSafely(() => clip.update(progress));
      }

      if (group.elapsedMs >= group.durationMs) {
        this.finishCurrentGroup();
        continue;
      }
      break;
    }
  }

  whenIdle(): Promise<void> {
    if (!this.isBusy || this.destroyed) return Promise.resolve();
    return new Promise<void>((resolve) => this.idleWaiters.push(resolve));
  }

  /** Finish every queued animation at its final visual state. */
  finishAll(): void {
    if (this.destroyed) return;
    while (this.groups.length > 0) {
      const group = this.groups[0]!;
      if (!group.started) {
        group.started = true;
        for (const clip of group.clips) this.runSafely(() => clip.start?.());
      }
      for (const clip of group.clips) this.runSafely(() => clip.update(1));
      this.finishCurrentGroup();
    }
  }

  cancelAll(): void {
    for (const group of this.groups) {
      for (const clip of group.clips) this.runSafely(() => clip.cancel?.());
    }
    this.groups.length = 0;
    this.resolveIdleWaiters();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.cancelAll();
    this.destroyed = true;
  }

  private finishCurrentGroup(): void {
    const group = this.groups.shift();
    if (!group) return;
    for (const clip of group.clips) this.runSafely(() => clip.complete?.());
    if (this.groups.length === 0) this.resolveIdleWaiters();
  }

  private resolveIdleWaiters(): void {
    const waiters = this.idleWaiters.splice(0);
    for (const resolve of waiters) resolve();
  }

  private runSafely(callback: () => void): void {
    try {
      callback();
    } catch (error) {
      console.error('UI animation failed:', error);
    }
  }
}
