import { useEffect, useSyncExternalStore } from 'react';

export interface PlaybackState {
  playing: boolean;
  ended: boolean;
  step: number;
}

/**
 * The play-through clock. Every showcase is a pure function of `t`, so scrubbing,
 * pausing and replaying are just changes to this one number. Discrete changes
 * (play state, step) notify React; continuous time goes to `onTime` listeners
 * that update the DOM directly, so the page does not re-render every frame.
 */
export class PlaybackClock {
  t = 0;
  private stepStarts: number[] = [0];
  private state: PlaybackState = { playing: false, ended: false, step: 0 };
  private readonly listeners = new Set<() => void>();
  private readonly timeListeners = new Set<(t: number) => void>();

  constructor(public duration: number) {}

  /** Switches to another showcase: new length and step boundaries, back to the start. */
  load(duration: number, stepStarts: number[], autoplay: boolean): void {
    this.duration = duration;
    this.stepStarts = stepStarts;
    this.t = 0;
    this.commit({ playing: autoplay, ended: false, step: 0 });
    this.emitTime();
  }

  getState = (): PlaybackState => this.state;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  onTime(fn: (t: number) => void): () => void {
    this.timeListeners.add(fn);
    fn(this.t);
    return () => this.timeListeners.delete(fn);
  }

  play(): void {
    if (this.state.ended) this.t = 0;
    this.commit({ ...this.state, playing: true, ended: false, step: this.stepAt(this.t) });
  }

  pause(): void {
    if (this.state.playing) this.commit({ ...this.state, playing: false });
  }

  toggle(): void {
    if (this.state.playing) this.pause();
    else this.play();
  }

  seek(t: number): void {
    this.t = Math.max(0, Math.min(this.duration, t));
    this.commit({ ...this.state, ended: this.t >= this.duration, step: this.stepAt(this.t) });
    this.emitTime();
  }

  jumpToStep(i: number): void {
    this.seek(this.stepStarts[Math.max(0, Math.min(this.stepStarts.length - 1, i))] + 0.001);
  }

  /** Advances time while playing; called once per animation frame. */
  advance(dt: number): void {
    if (!this.state.playing) return;
    // rAF timestamps can predate the effect that started the loop, so dt may be < 0.
    this.t = Math.min(this.duration, this.t + Math.max(0, Math.min(dt, 0.1)));
    const step = this.stepAt(this.t);
    if (this.t >= this.duration) this.commit({ playing: false, ended: true, step });
    else if (step !== this.state.step) this.commit({ ...this.state, step });
    this.emitTime();
  }

  stepAt(t: number): number {
    let i = 0;
    while (i + 1 < this.stepStarts.length && t >= this.stepStarts[i + 1]) i++;
    return i;
  }

  private commit(next: PlaybackState): void {
    const s = this.state;
    if (s.playing === next.playing && s.ended === next.ended && s.step === next.step) return;
    this.state = next;
    this.listeners.forEach((fn) => fn());
  }

  private emitTime(): void {
    this.timeListeners.forEach((fn) => fn(this.t));
  }
}

export function usePlayback(clock: PlaybackClock): PlaybackState {
  return useSyncExternalStore(clock.subscribe, clock.getState, clock.getState);
}

/** Drives the clock from requestAnimationFrame while `active` (on screen, tab visible). */
export function useClockDriver(clock: PlaybackClock, active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      clock.advance((now - last) / 1000);
      last = now;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [clock, active]);
}
