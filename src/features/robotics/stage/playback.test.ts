import { describe, expect, it, vi } from 'vitest';
import { PlaybackClock } from './playback';

describe('PlaybackClock', () => {
  it('advances through steps, ends, and replays from the start', () => {
    const clock = new PlaybackClock(10);
    clock.load(10, [0, 4, 7], true);
    const listener = vi.fn();
    clock.subscribe(listener);
    for (let i = 0; i < 50; i++) clock.advance(0.1);
    expect(clock.getState().step).toBe(1);
    for (let i = 0; i < 100; i++) clock.advance(0.1);
    expect(clock.t).toBe(10);
    expect(clock.getState()).toEqual({ playing: false, ended: true, step: 2 });
    clock.play();
    expect(clock.t).toBe(0);
    expect(clock.getState().playing).toBe(true);
    expect(listener).toHaveBeenCalled();
  });

  it('ignores negative and huge frame gaps', () => {
    const clock = new PlaybackClock(10);
    clock.load(10, [0], true);
    clock.advance(-0.5);
    expect(clock.t).toBe(0);
    clock.advance(5);
    expect(clock.t).toBeCloseTo(0.1);
  });

  it('seeks, clamps and jumps to steps, notifying time listeners', () => {
    const clock = new PlaybackClock(10);
    clock.load(10, [0, 4, 7], false);
    const times: number[] = [];
    clock.onTime((t) => times.push(t));
    clock.seek(20);
    expect(clock.t).toBe(10);
    clock.jumpToStep(1);
    expect(clock.getState().step).toBe(1);
    expect(clock.t).toBeCloseTo(4.001);
    expect(times.at(-1)).toBeCloseTo(4.001);
  });
});
