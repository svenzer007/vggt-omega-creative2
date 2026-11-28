import type { ReactNode } from 'react';

export type LabelTone = 'blue' | 'violet' | 'coral' | 'green' | 'amber';

export interface LabelBehaviour {
  position: [number, number, number];
  /** Opacity (0..1) for the current time and view; the label hides at 0. */
  show: (t: number, view: 'baseline' | 'vggt') => number;
  /** Follow a moving object: called every frame to move the label. */
  track?: (t: number, out: [number, number, number]) => void;
}

export interface LabelEntry {
  id: string;
  tone: LabelTone;
  content: ReactNode;
  /** Latest behaviour, read every frame (so closures over mode and time stay fresh). */
  behaviour: () => LabelBehaviour;
}

/**
 * Scene callouts live in the page's own React tree rather than in per-label React roots:
 * labels inside the canvas register here, one DOM layer renders them, and one frame
 * callback projects them onto the screen.
 */
export class LabelRegistry {
  private entries: LabelEntry[] = [];
  private readonly listeners = new Set<() => void>();
  readonly elements = new Map<string, HTMLDivElement>();

  upsert(entry: LabelEntry): void {
    const i = this.entries.findIndex((e) => e.id === entry.id);
    if (i >= 0) {
      const prev = this.entries[i];
      if (prev.tone === entry.tone && prev.content === entry.content) { this.entries[i] = entry; return; }
      this.entries = this.entries.map((e, k) => (k === i ? entry : e));
    } else {
      this.entries = [...this.entries, entry];
    }
    this.emit();
  }

  remove(id: string): void {
    if (!this.entries.some((e) => e.id === id)) return;
    this.entries = this.entries.filter((e) => e.id !== id);
    this.emit();
  }

  all(): readonly LabelEntry[] { return this.entries; }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): readonly LabelEntry[] => this.entries;

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }
}
