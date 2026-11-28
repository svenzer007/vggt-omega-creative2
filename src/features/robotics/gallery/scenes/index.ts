import type { ComponentType } from 'react';
import { AgriScene, DrivingScene } from './field';
import { CalibScene, NbvScene, PolicyScene, TwinScene, type SceneProps } from './manipulation';
import { LanguageScene, OdometryScene, RelocScene } from './navigation';
import { CobotScene, DatasetsScene, FleetScene } from './others';

export type { SceneProps };

export const MINI_SCENES: Record<string, ComponentType<SceneProps>> = {
  policy: PolicyScene,
  calib: CalibScene,
  twin: TwinScene,
  nbv: NbvScene,
  odometry: OdometryScene,
  reloc: RelocScene,
  language: LanguageScene,
  agri: AgriScene,
  driving: DrivingScene,
  fleet: FleetScene,
  cobot: CobotScene,
  datasets: DatasetsScene,
};
