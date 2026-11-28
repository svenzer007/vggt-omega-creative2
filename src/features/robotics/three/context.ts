import { createContext, useContext } from 'react';
import type { Showcase, ViewMode } from '../data/showcases';
import type { PlaybackClock } from '../stage/playback';
import type { LabelRegistry } from './labels';

export interface StageContextValue {
  clock: PlaybackClock;
  showcase: Showcase;
  mode: ViewMode;
  reduced: boolean;
  labels: LabelRegistry;
}

export const StageContext = createContext<StageContextValue | null>(null);

export function useStage(): StageContextValue {
  const value = useContext(StageContext);
  if (!value) throw new Error('useStage must be used inside the showcase canvas');
  return value;
}

/** The reconstruction to draw at time `t`: the script's choice unless the viewer picked one. */
export function viewAt(showcase: Showcase, mode: ViewMode, t: number): 'baseline' | 'vggt' {
  if (mode !== 'story') return mode;
  let view = showcase.steps[0].view;
  for (const s of showcase.steps) if (t >= s.at) view = s.view;
  return view;
}

export const modelUrl = (name: string): string => `${import.meta.env.BASE_URL}models/${name}.glb`;
