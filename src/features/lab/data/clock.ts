/**
 * Shared play-through position, written by the video panel and read every frame by the
 * 3D view. `pos` is a fractional frame index (12.4 = 40 % of the way from frame 12 to 13).
 * Kept outside React state so the video can drive the scene at full frame rate.
 */
export class FrameClock {
  pos = 0;
  playing = false;
  private readonly listeners = new Set<(pos: number) => void>();

  set(pos: number, playing = this.playing): void {
    this.pos = pos;
    this.playing = playing;
    this.listeners.forEach((fn) => fn(pos));
  }

  subscribe(fn: (pos: number) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
